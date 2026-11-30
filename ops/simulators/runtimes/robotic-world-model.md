# Robotic World Model and Lucky Engine runtime notes

Reviewed 2026-11-30.

## Robotic World Model

ETH Zurich released separate packages for two workflows. The full Robotic World Model extension uses Isaac Lab for simulation data collection, visualization, fine-tuning and policy evaluation. Its commands point to run-specific model and policy checkpoints. Robotic World Model Lite ships the authors' pretrained RWM-U dynamics ensemble for an ANYmal D flat-ground environment and an offline state/action trajectory. Its dynamics predictions run through PyTorch without Isaac Lab. Hardware or physics-simulator evaluation of a trained policy remains a separate path. [Full extension](https://github.com/leggedrobotics/robotic_world_model) · [Lite documentation](https://github.com/leggedrobotics/robotic_world_model_lite/blob/13a798e9d35dabf12c0e6e02977b25ec64dfb2bd/readme.md) · [Research project](https://sites.google.com/view/uncertainty-aware-rwm).

The reviewed Lite tree ships `assets/models/pretrain_rnn_ens.pt` (25,054,639 bytes) and `assets/data/state_action_data_0.csv` (6,655,258 bytes, 10,000 rows). Source and both files are in the Apache-2.0 repository at `13a798e9d35dabf12c0e6e02977b25ec64dfb2bd`; the BSD-3-Clause algorithm library was read at `18eebcdd7145284c8d5eed5d8ed1a4b96c649693`. The packaged lab distributes derived float32 inference tensors and three excerpt windows under the upstream licence. The scoped example models a history of 45 states and 12 actions for the quadruped, with 32 input steps, eight forecast steps and five ensemble heads. [Lite configuration](https://github.com/leggedrobotics/robotic_world_model_lite/blob/13a798e9d35dabf12c0e6e02977b25ec64dfb2bd/scripts/configs/anymal_d_flat_cfg.py) · [Lite license](https://github.com/leggedrobotics/robotic_world_model_lite/blob/13a798e9d35dabf12c0e6e02977b25ec64dfb2bd/LICENCE) · [Algorithm library license](https://github.com/leggedrobotics/rsl_rl_rwm/blob/18eebcdd7145284c8d5eed5d8ed1a4b96c649693/LICENSE).

**Observed execution.** The official checkpoint at iteration 5,000 loaded strictly into the upstream five-head GRU ensemble with PyTorch 2.15.0 on macOS ARM64 CPU. The first valid recorded 32-step history supplied the initial state and its recorded actions. Feeding each predicted state into the following forecast produced eight finite outputs, with a vector of body-frame velocity, eight contact probabilities, termination probability and the author's two aggregate uncertainty values at each step. An example first-step body-frame X velocity was −0.9452 m/s predicted versus −0.9168 m/s in the released trajectory. This checks execution and I/O in one trajectory excerpt. It provides no evidence of accuracy on a held-out test set or at longer horizons. [Runner](check_robotic_world_model.py) · [Measured output and asset checksums](../../../simulators/assets/rwm-lite-output.json).

Run the check with the two pinned checkouts and Python 3.12 with PyTorch 2.15.0, GitPython 3.2.1 and tensordict 0.15.6. There is no need to run the training script or install Isaac for this check.

```sh
python check_robotic_world_model.py /path/to/robotic_world_model_lite /path/to/rsl_rl_rwm
```

## Browser experiment

The RWM-U Lite lab runs the authors’ pinned checkpoint in the browser over the three published history excerpts. The eight forecast steps compute fresh body-frame velocities, contact probabilities, termination probability and the state-uncertainty aggregates. The downloadable forecast includes both the predictions and the source trajectory. The original PyTorch comparison remains in the simulator profile.

The first run downloads and verifies the SHA-256 of a 7,982,276-byte package of 106 float32 tensors. It excludes training state. The live lab and its two complete upstream licences are served together. [Browser experiment](https://whyhumanoid.com/simulators/labs/rwm-lite/) · [Recorded CPU comparison](https://whyhumanoid.com/simulators/robotic-world-model/#learned-run).

Rebuild the browser package with the same two pinned git checkouts and PyTorch. From the repository root, run:

```sh
python ops/simulators/runtimes/prepare-rwm-lite-browser.py /path/to/robotic_world_model_lite /path/to/rsl_rl_rwm simulators/labs/rwm-lite
node --test tools/test-rwm-lite.mjs
```

## Lucky Engine

Lucky Engine 2026.3 runs through a proprietary graphical desktop editor that requires Vulkan 1.3 and explicitly provides no headless or unattended mode. Its gRPC API controls an already running editor and defaults to loopback without TLS. The standard EULA limits installation to a non-transferable, non-sublicensable license, restricts making the engine executable available to third parties outside a compiled entertainment game, mandates online usage tracking for standard use, and assesses usage fees for applicable commercial robotics data generation. It describes rights in recordings produced through valid use. It does not expressly authorize operating a public interactive simulator on behalf of Why Humanoid? visitors, so publishing live third-party access needs the vendor's confirmation. [Lucky Engine EULA, §§2–5](https://luckyrobots.com/license) · [Command line and no-headless policy](https://docs.luckyrobots.com/stable/command-line/) · [gRPC API](https://docs.luckyrobots.com/2026.3/grpc-api/).
