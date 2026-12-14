// Numerical Gemm/Elu inference for reviewed feed-forward locomotion policies.
// Original policy weights and provenance retain their own licences.
export function createLocomotionPolicy(config, buffer) {
  const weights = new Float32Array(buffer);
  let width = config.inputSize;
  for (const layer of config.layers) {
    if (layer.inputs !== width || !['elu', 'linear'].includes(layer.activation)
        || layer.weightsOffset < 0 || layer.biasOffset + layer.outputs > weights.length) {
      throw new Error('Unsupported or incomplete policy network.');
    }
    width = layer.outputs;
  }
  if (width !== config.outputSize) throw new Error('Policy output width mismatch.');
  function infer(input) {
    if (input.length !== config.inputSize || !Array.from(input).every(Number.isFinite)) {
      throw new Error('Invalid policy observation.');
    }
    let values = Float32Array.from(input);
    for (const layer of config.layers) {
      const next = new Float32Array(layer.outputs);
      for (let row = 0; row < layer.outputs; row++) {
        let sum = weights[layer.biasOffset + row];
        const offset = layer.weightsOffset + row * layer.inputs;
        for (let col = 0; col < layer.inputs; col++) sum += weights[offset + col] * values[col];
        const value = Math.fround(sum);
        next[row] = layer.activation === 'elu' && value < 0 ? Math.expm1(value) : value;
      }
      values = next;
    }
    if (!Array.from(values).every(Number.isFinite)) throw new Error('Non-finite policy action.');
    return values;
  }
  function observe({ angularVelocity, gravity, command, positions, velocities, lastActions }) {
    const values = [];
    for (const term of config.recipe) {
      const source = term.kind === 'angularVelocity' ? angularVelocity
        : term.kind === 'gravity' ? gravity : term.kind === 'command' ? command
        : term.kind === 'actions' ? lastActions
        : term.indices.map((i) => term.kind === 'positions'
          ? positions[i] - config.defaultPositions[i] : velocities[i]);
      values.push(...Array.from(source, (v) => v * term.scale));
    }
    if (values.length !== config.inputSize) throw new Error('Policy observation recipe mismatch.');
    return Float32Array.from(values);
  }
  function targets(actions) {
    const result = Float32Array.from(config.defaultPositions);
    config.actionJointIndices.forEach((joint, i) => {
      const value = config.defaultPositions[joint] + config.actionScale[i] * actions[i];
      const clip = config.targetClip[i];
      result[joint] = clip ? Math.max(clip[0], Math.min(clip[1], value)) : value;
    });
    return result;
  }
  return { infer, observe, targets };
}
