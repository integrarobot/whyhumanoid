import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";

import { fetchModel, rollout } from "../simulators/labs/rwm-lite/infer.mjs";

const lab = new URL("../simulators/labs/rwm-lite/", import.meta.url);
const body = readFileSync(new URL("rwm-weights.bin", lab));
const metadata = JSON.parse(readFileSync(new URL("rwm-inputs.json", lab), "utf8"));
const reference = JSON.parse(readFileSync(new URL("../simulators/assets/rwm-lite-output.json", import.meta.url), "utf8"));
const buffer = body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength);

test("Browser checkpoint and first history agree with the recorded PyTorch forecast", () => {
  assert.equal(createHash("sha256").update(body).digest("hex"), metadata.sha256);
  assert.equal(metadata.checkpointSha256, reference.checkpointSha256);
  assert.equal(metadata.bytes, body.byteLength);
  const frames = rollout({ metadata, buffer }, reference.firstDataRowZeroBased);
  assert.equal(frames.length, reference.predictions.length);
  for (const [index, measured] of frames.entries()) {
    for (const [key, value] of Object.entries(measured)) {
      const expected = reference.predictions[index][key];
      const numbers = [value].flat();
      const targets = [expected].flat();
      assert.equal(numbers.length, targets.length, key);
      for (const [axis, number] of numbers.entries()) {
        assert.ok(Math.abs(number - targets[axis]) < 2e-6, `${key} at forecast step ${index + 1}`);
      }
    }
  }
});

test("Recorded input histories produce distinct forecasts with fresh recurrent state", () => {
  const model = { metadata, buffer };
  const initial = rollout(model, 0);
  assert.notDeepEqual(initial, rollout(model, 2000));
  assert.notDeepEqual(initial, rollout(model, 6000));
  assert.deepEqual(initial, rollout(model, 0));
});

test("A corrupted payload is rejected before inference", async (t) => {
  t.mock.method(globalThis, "fetch", async (url) =>
    url.pathname.endsWith(".json") ? Response.json(metadata) : new Response("damaged checkpoint"));
  await assert.rejects(fetchModel(), /checkpoint hash did not match/);
});
