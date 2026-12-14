import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createLocomotionPolicy } from '../simulators/assets/locomotion-policy.js';
import { robotLabs, validateRobotLabs } from './robot-labs-view.mjs';
const root = new URL('../simulators/assets/robot-labs/asimov-1/', import.meta.url);
const read = (path) => readFileSync(new URL(path, root));
const manifest = JSON.parse(read('manifest.json'));
const vectors = JSON.parse(readFileSync(new URL('./fixtures/asimov-policy-vectors.json', import.meta.url)));
test('the public experiment registry refuses undeclared internal fields and incompatible paths', () => {
  const data = robotLabs();
  assert.throws(() => validateRobotLabs({ ...data, internalNote: 'private workflow detail' }), /Invalid/);
  const invalid = structuredClone(data); invalid.experiments[0].privateDetail = 'not a public field';
  assert.throws(() => validateRobotLabs(invalid), /Invalid/);
  const path = structuredClone(data); path.experiments[0].manifest = '/elsewhere.json';
  assert.throws(() => validateRobotLabs(path), /Invalid/);
});
test('all distributed model, configuration and policy bytes match the versioned manifest', () => {
  const unique = new Set();
  for (const file of manifest.files) {
    assert(!unique.has(file.path)); unique.add(file.path);
    const bytes = read(file.path); assert.equal(bytes.length, file.bytes);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), file.sha256, file.path);
  }
  assert.equal(manifest.robotRevision, '35ae7b3581ce36762bfddb00b8fc5e7c957ee7fa');
  assert.equal(robotLabs().experiments[0].id, manifest.id);
});
for (const reference of vectors) {
  const config = JSON.parse(read(`${reference.id}.json`));
  const bytes = read(config.weights);
  const policy = createLocomotionPolicy(config, bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  test(`${reference.id}: independent ONNX Runtime vectors agree with the numerical browser network`, () => {
    let maxError = 0;
    for (const vector of reference.vectors) {
      const actual = policy.infer(vector.input);
      actual.forEach((value, i) => { maxError = Math.max(maxError, Math.abs(value - vector.output[i])); });
    }
    assert(maxError < 2e-5, `Maximum absolute action difference ${maxError}`);
    assert.throws(() => policy.infer([NaN]), /Invalid/);
  });
  test(`${reference.id}: observation motor slots, scales, leg-only actions and ankle target clips`, () => {
    const positions = config.defaultPositions.map((v, i) => v + .01 * i);
    const velocities = positions.map((_, i) => i);
    const input = policy.observe({ angularVelocity: [4, 8, 12], gravity: [0, 0, -1], command: [.3, .1, .2], positions, velocities, lastActions: new Float32Array(config.outputSize) });
    assert.deepEqual(Array.from(input.slice(0, 3)), [1, 2, 3]);
    assert.equal(input.length, config.inputSize);
    assert(Math.abs(input[10] - .01) < 1e-6); // second joint in the first motor slot
    const targets = policy.targets(new Float32Array(config.outputSize).fill(100));
    assert(Math.abs(targets[5] - .09) < 1e-6); assert(Math.abs(targets[11] - .09) < 1e-6);
    if (reference.id === 'legs-only') assert.deepEqual(Array.from(targets.slice(12)), Array.from(Float32Array.from(config.defaultPositions.slice(12))));
  });
}
