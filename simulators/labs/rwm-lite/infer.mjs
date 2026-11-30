// Browser inference for the pinned RWM-U Lite checkpoint. The recurrent gates and ensemble reduction follow
// leggedrobotics/rsl_rl_rwm at 18eebcdd7145284c8d5eed5d8ed1a4b96c649693 (BSD 3-Clause).
const f32 = Math.fround;
const sigmoid = (x) => 1 / (1 + Math.exp(-x));
const softplus = (x) => x > 20 ? x : Math.log1p(Math.exp(x));
const hiddenWidth = 256;
const headCount = 5;

function readTensors(metadata, buffer) {
  const size = buffer.byteLength;
  if (size !== metadata.bytes) throw new RangeError("The model payload has the wrong length.");
  if (new Uint8Array(new Uint16Array([1]).buffer)[0] !== 1) {
    throw new Error("The model payload requires a little-endian browser.");
  }
  const tensors = new Map();
  for (const [name, {offsetBytes, shape}] of Object.entries(metadata.tensors)) {
    const length = shape.reduce((count, axis) => count * axis, 1);
    tensors.set(name, {shape, values: new Float32Array(buffer, offsetBytes, length)});
  }
  return (name) => {
    const tensor = tensors.get(name);
    if (!tensor) throw new Error(`The model is missing the tensor ${name}.`);
    return tensor;
  };
}

function linear(input, weight, bias, output) {
  const columns = input.length;
  for (let row = 0, offset = 0; row < output.length; row += 1, offset += columns) {
    let val = bias[row];
    for (let col = 0; col < columns; col += 1) val += input[col] * weight[offset + col];
    output[row] = val;
  }
}

function recurrent(tensor, base, layers = 2) {
  const prefix = `${base}.memory.rnn`;
  const state = Array.from({length: layers}, () => new Float32Array(hiddenWidth));
  const params = state.map((_, layer) =>
    ["weight_ih", "bias_ih", "weight_hh", "bias_hh"].map((key) => tensor(`${prefix}.${key}_l${layer}`).values));
  const inputs = new Float32Array(hiddenWidth * 3);
  const history = new Float32Array(hiddenWidth * 3);
  return (observations) => {
    let downstream = observations;
    for (let layer = 0; layer < layers; layer += 1) {
      const current = state[layer];
      const [inputWeights, inputBias, hiddenWeights, hiddenBias] = params[layer];
      linear(downstream, inputWeights, inputBias, inputs);
      linear(current, hiddenWeights, hiddenBias, history);
      for (let col = 0; col < hiddenWidth; col += 1) {
        const resetGate = col;
        const updateGate = hiddenWidth + col;
        const candidate = 2 * hiddenWidth + col;
        const r = f32(sigmoid(f32(inputs[resetGate] + history[resetGate])));
        const z = f32(sigmoid(f32(inputs[updateGate] + history[updateGate])));
        const n = f32(Math.tanh(f32(inputs[candidate] + f32(r * history[candidate]))));
        current[col] = (1 - z) * n + z * current[col];
      }
      downstream = current;
    }
    return downstream;
  };
}

function head(tensor, prefix) {
  const a = tensor(prefix + ".0.weight");
  const b = tensor(prefix + ".0.bias");
  const c = tensor(prefix + ".2.weight");
  const d = tensor(prefix + ".2.bias");
  const middle = new Float32Array(a.shape[0]);
  const result = new Float32Array(c.shape[0]);
  return (signal) => {
    linear(signal, a.values, b.values, middle);
    for (let index = 0; index < middle.length; index += 1) middle[index] = Math.max(0, middle[index]);
    linear(middle, c.values, d.values, result);
    return result;
  };
}

function stateHead(tensor, index) {
  const prefix = `state_heads.${index}`;
  const mean = head(tensor, prefix + ".state_mean_layers");
  const logStd = head(tensor, prefix + ".state_logstd_layers");
  const lower = tensor(prefix + ".state_min_logstd").values;
  const delta = tensor(prefix + ".state_log_delta_logstd").values;
  const upper = lower.map((value, i) => value + f32(Math.exp(delta[i])));
  return (signal, previous) => ({
    mean: mean(signal).map((value, i) => value + previous[i]),
    std: logStd(signal).map((value, i) => {
      const capped = f32(upper[i] - f32(softplus(f32(upper[i] - value))));
      return Math.exp(f32(lower[i] + f32(softplus(f32(capped - lower[i])))));
    }),
  });
}

function meanHeads(values) {
  const result = new Float32Array(values[0].length);
  for (let i = 0; i < result.length; i += 1) {
    let total = 0;
    for (const row of values) total += row[i];
    result[i] = total / values.length;
  }
  return result;
}

function uncertainty(heads, average) {
  let aleatoric = 0;
  let epistemic = 0;
  for (let axis = 0; axis < average.length; axis += 1) {
    let aleatoricSum = 0;
    let epistemicSum = 0;
    for (const item of heads) {
      aleatoricSum += item.std[axis];
      epistemicSum += (item.mean[axis] - average[axis]) ** 2;
    }
    aleatoric += aleatoricSum / heads.length;
    epistemic += Math.sqrt(epistemicSum / (heads.length - 1));
  }
  return [aleatoric, epistemic];
}

export async function fetchModel() {
  const [record, data] = await Promise.all([
    fetch(new URL("rwm-inputs.json", import.meta.url)),
    fetch(new URL("rwm-weights.bin", import.meta.url)),
  ]);
  if (!record.ok || !data.ok) throw new Error("The checkpoint or its input histories could not be loaded.");
  const [metadata, buffer] = await Promise.all([record.json(), data.arrayBuffer()]);
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", buffer));
  const digest = Array.from(hash, (value) => value.toString(16).padStart(2, "0")).join("");
  if (digest !== metadata.sha256) throw new Error("The checkpoint hash did not match the published manifest.");
  return {metadata, buffer};
}

export function rollout({metadata, buffer}, rowIndex) {
  const selected = metadata.windows.find((window) => window.rowIndex === rowIndex);
  if (!selected) throw new RangeError("Choose one of the recorded input histories.");
  const tensors = readTensors(metadata, buffer);
  const stateEncoder = recurrent(tensors, "state_base");
  const auxEncoder = recurrent(tensors, "auxiliary_base");
  const indices = Array.from({length: headCount}, (_, index) => index);
  const states = indices.map((index) => stateHead(tensors, index));
  const contacts = indices.map((index) => head(tensors, `auxiliary_heads.${index}.contact_layers`));
  const termination = indices.map((index) => head(tensors, `auxiliary_heads.${index}.termination_layers`));
  const mean = Float32Array.from(metadata.stateMean);
  const std = Float32Array.from(metadata.stateStd);
  const input = new Float32Array(metadata.stateWidth + metadata.actionWidth);
  let normalized;
  let stateSignal;
  let auxSignal;

  function encode(state, action) {
    input.set(state, 0);
    input.set(action, metadata.stateWidth);
    stateSignal = stateEncoder(input);
    auxSignal = auxEncoder(input);
  }

  for (let index = 0; index < metadata.historyLength; index += 1) {
    normalized = Float32Array.from(selected.states[index], (value, axis) => f32(f32(value) - mean[axis]) / std[axis]);
    encode(normalized, selected.actions[index]);
  }

  const frames = [];
  for (let index = 0; index < metadata.forecastLength; index += 1) {
    if (index > 0) encode(normalized, selected.actions[metadata.historyLength + index - 1]);
    const distribution = states.map((predict) => predict(stateSignal, normalized));
    normalized = meanHeads(distribution.map((item) => item.mean));
    const [aleatoric, epistemic] = uncertainty(distribution, normalized);
    frames.push({
      ahead: index + 1,
      predictedBodyLinearVelocityMps: Array.from(normalized.slice(0, 3), (value, axis) => f32(f32(value * std[axis]) + mean[axis])),
      recordedBodyLinearVelocityMps: Array.from(Float32Array.from(selected.recordedVelocity[index])),
      aleatoricNormalizedAggregate: aleatoric,
      epistemicNormalizedAggregate: epistemic,
      predictedContacts: Array.from(meanHeads(contacts.map((predict) => predict(auxSignal))), sigmoid),
      predictedTermination: sigmoid(meanHeads(termination.map((predict) => predict(auxSignal)))[0]),
    });
  }
  return frames;
}
