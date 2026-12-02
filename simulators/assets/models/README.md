# Humanoid visual models for the task lab

Source: [CodePawl Open Robots GLB dataset](https://huggingface.co/datasets/codepawl/open-robots-glb), revision `89daf169ecc8ccefdc22c2bb44b78a7e37ae9bc9`, retrieved 2026-12-02. Converted by CodePawl from the robot descriptions credited below. These are the nine humanoids in the existing reviewed explorer list (`tools/robot-model-explorer.json`). The external explorer remains independent.

## Rights and changes

Each model retains its own licence in `<id>/LICENSE.txt`. The dataset's original `LICENSES.md` is preserved here, including its credit for CC0 surface maps. `metadata.json` preserves the selected source records. `provenance.json` records the source and local GLB SHA-256 digests.

The preview GLBs were downloaded from `preview/<id>/<id>.glb`. Their embedded JPEG images were extracted verbatim to `<id>/texture-N.jpg` and the GLB image references were changed to those local relative URLs. Geometry, binary buffer, materials, transforms and node hierarchy were left unchanged. This packaging change allows the existing Content Security Policy to load the images from the same origin. `joints.json` comes from `joints/<id>/<id>.json` in the same pinned revision.

The task lab scales the chosen visual model to 1.6 m and grounds its feet or wheels after illustrative crouch. Its optional joint animation uses the supplied joint axes and bounds, with bounded cyclic-coordinate descent to bring the visual hand toward the guided target. Not every asset can reach the generic target: the API exposes the residual visual hand error. This is not a calibrated controller or a simulation of that robot's masses, contacts, actuators, locomotion or reach. The generic task physics is unchanged when a model is selected. Calvin remains the site's own default illustration.

## Included models

| Model | ID | Licence | Credited authors |
|---|---|---|---|
| LimX Luna | `limx_luna` | Apache-2.0 | LimX Dynamics |
| Unitree H1-2 | `unitree_h1_2` | BSD-3-Clause | 2016-2022 HangZhou YuShu TECHNOLOGY CO.,LTD. ("Unitree Robotics") |
| Unitree H2 | `unitree_h2` | BSD-3-Clause | 2016-2022 HangZhou YuShu TECHNOLOGY CO.,LTD. ("Unitree Robotics") |
| LimX Oli | `limx_oli` | Apache-2.0 | LimX Dynamics |
| BXI Elf2 | `bxi_elf2` | Apache-2.0 | BXI Robotics |
| Unitree R1 | `unitree_r1` | BSD-3-Clause | 2016-2022 HangZhou YuShu TECHNOLOGY CO.,LTD. ("Unitree Robotics") |
| IIT ergoCub | `ergocub_sn003` | BSD-3-Clause | 2022, iCub Tech |
| Bambot v0 | `bambot_v0` | Apache-2.0 | Tim Qian |
| 1X EVE R3 | `eve_r3` | Apache-2.0 | 1X / Halodi |
