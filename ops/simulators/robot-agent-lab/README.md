# Robot Agent Lab (WH-RAL-20261229)

Free experiment at `/simulators/labs/robot-agent-lab/`. Three tasks share one DOM-free episode contract that runs in the browser and in Node. This file records how to reproduce every stored result. The follow-on design (not enabled) is in `architecture.md`.

## Files

- Contract and adapters: `simulators/assets/robot-agent-lab/contract.js`, `grip.js`, `g1.js`, `g1-evidence.js`, `dispatch.js`; the palletizing mirror `simulators/assets/palletizing-model.js`.
- Browser: `lab.js`, `paths.js`, `studio.js`, `tasks.js`, `brief.js`, `replay.js`, `engines.js`, `grip-worker.js`, `suite-worker.js`, `lab.css`.
- Page generator: `tools/robot-agent-lab-view.mjs`, called by `tools/build-pages.mjs` through `tools/simulators-view.mjs`.
- Node tools: `tools/robot-agent-lab.mjs` (grip), `tools/robot-agent-lab-g1.mjs` (G1 delivery), `tools/robot-agent-lab-tasks.mjs` (decision and dispatch fixtures), `tools/robot-agent-lab-bridge.mjs` (offline JSON-lines bridge).
- Tests: `tools/test-robot-agent-lab.mjs`, `tools/test-robot-agent-lab-tasks.mjs` (unit), `tools/verify-robot-agent-lab.mjs` (browser).
- Claude's own bridge episode: `claude-grip-2026-12-29/`.
- Screenshots: `evidence-2026-12-29/` (WebP, from the browser check).

## Fixtures (SHA-256, first 16 hex)

| File | SHA-256 | Produced by |
|---|---|---|
| `grip-reference.json` | 9b4e2311029aa83b | `node --no-warnings tools/robot-agent-lab.mjs` |
| `grip-suite-v1.json` (30 cases, seed 20261229) | c8fcc3c26d27308a | `node --no-warnings tools/robot-agent-lab.mjs suite` |
| `grip-claude-bridge.json` | 4ac5ff0fb972e803 | bridge run, see `claude-grip-2026-12-29/README.md` |
| `g1-delivery.json` (paired runs) | b1cccd50d911e4f1 | `node --no-warnings tools/robot-agent-lab-g1.mjs paired` |
| `g1-batch-evidence.json` (100 runs, seed 20261218) | e0decc5b2cbb5a05 | `node --no-warnings tools/robot-agent-lab-g1.mjs batch` |
| `g1-decisions.json` | e49216214b78429c | `node --no-warnings tools/robot-agent-lab-tasks.mjs` |
| `dispatch-reference.json` | c4ac73411640345d | `node --no-warnings tools/robot-agent-lab-tasks.mjs` |

Engines: Rapier 3D 0.21.0 through `simulators/assets/rapier/physics.js` (build `05daf753f9af`); MuJoCo 4.0.1 WASM through the unchanged Humanoid Skills core and worker (`codeSha256` 44921a4a…). Node 22.24.0, Playwright 1.62.1 with the preinstalled Chromium.

## Local checks

Run these commands to check the preview locally. This draft also includes a dedicated Agent Lab step in the CI proposal.

```bash
node --no-warnings tools/robot-agent-lab.mjs --check
node --no-warnings tools/robot-agent-lab.mjs --check --suite
node --no-warnings tools/robot-agent-lab-tasks.mjs --check
node --no-warnings tools/robot-agent-lab-g1.mjs validate
node --no-warnings tools/robot-agent-lab-g1.mjs paired --check
node --no-warnings --test tools/test-robot-agent-lab.mjs tools/test-robot-agent-lab-tasks.mjs
node tools/verify-robot-agent-lab.mjs
```

The full batch took 36.7 minutes at concurrency 3 in the original evaluation. `validate` re-checks the stored batch against the Humanoid Skills batch contract, and `batch-sample --rows 0,50,99` recomputes chosen rows in about a minute and compares them byte for byte.

## Stored facts

- Grip: 11 N per jaw is not held from 2.500 s (minimum lift 148.01 mm against 160 mm); 12 N is held (minimum lift 179.22 mm). Hidden friction stays out of every observation until the episode ends.
- G1 paired runs: box offset −5 cm in X and 0 cm in Y, mass 0.6 kg, friction 0.6. The same pickup is delivered with the default target and not delivered with the target moved to centerXm −0.85: delivery margin about −0.0674 m at 9.4 s.
- G1 batch (seed 20261218): 100 runs, 93 pickups, 34 delivered, 0 falls. The 59 picked-up boxes that are not delivered all fail the upright check, and 15 of them also end outside the zone. A pickup-only rule accepts those 59 (false acceptances by the rule) and rejects the 7 runs without a pickup; the evidence-aware rule records 34 correct acceptances, 66 correct rejections and no false decisions. They are a rule's errors on recorded runs, not mistakes of any language model.
- Dispatch (illustrative timings, 120 s, 1 position, 1 AMR, 4 boxes per pallet): (6, 42), (3, 42) and (6, 18) are compared; the target (at least 4 pallets at dispatch, 0 blocked seconds at 6 s per box) is met for integer AMR cycles from 10 to 24 s.

## Performance (this container)

- Grip episode in Node: Rapier load about 0.1 s; one two-trial episode 0.2 to 0.4 s.
- Dispatch: 1,350 settings simulated and event-counted in about 20 ms.
- G1 paired runs: 62 s; full batch 36.7 minutes at concurrency 3.
- Browser fresh G1 run: about 58 s of simulation plus about 3 s loading MuJoCo, in a worker that cancel stops.

## Limitations

- All three tasks are simulations or an illustrative process model. None measures a real robot, gripper, AMR or supplier.
- Actors are humans, rules shipped with the page and recorded decisions imported through the bridge. No model is called from the page; no paid inference is enabled.
- The 30-case grip suite is public and seeded: it measures behaviour, not generalisation.
- The palletizing model is a verbatim mirror of the lab's `simulate()`; a text-equality test keeps them identical. A single source would need the generator that reads the lab file's text to read the module instead.
