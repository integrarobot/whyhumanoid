# Barkour Robot by Google DeepMind

[whyhumanoid profile](<https://whyhumanoid.com/other-robots/barkour-robot/>) · Other Robots · Atlas snapshot 2026-12-18

## Identification

- Version: vB is the current release; v0 is the earlier hardware.
- Families: Legged & Inspection Robots
- Architecture: Legged
- Website: [Model website](<https://github.com/google-deepmind/barkour_robot>)

## Tasks and integration

- Tasks: Learn and research
- Purposes: Research
- Environments: Laboratory
- Control: Not recorded
- Human assistance: Researchers assemble and commission the hardware, configure controllers and supervise experiments.
- Relationship to humanoids: No relationship stated. No reviewed source establishes operation alongside a humanoid.

## Reported capabilities

- A quadruped research platform with released CAD, electronics, cable drawings, assembly guides and low-level software.
- The current release is hardware vB, offered as fixed-head and actuated-head designs; the latter includes a mouth gripper. Older v0 resources are linked separately.
- The project provides EtherCAT actuator-control resources, Pigweed-based firmware and MuJoCo/MJX simulation references.

## Requirements

- Match the vB or v0 hardware resources and the chosen head configuration.
- Follow the getting-started guide for battery handling and the series-connected wireless/on-robot torque-stop controls; keep external stop access available.

## Availability and terms as reported

Research platform

- Self-build project: software is under Apache 2.0, while all other materials, including the hardware design, are under CC BY-NC 4.0, which covers non-commercial use. Files are provided as is, without warranty. · As of 2026-12-15 · [Source](<https://github.com/google-deepmind/barkour_robot>)

## Cases in the Other Robots atlas

No atlas case explicitly names this model.

See the model profile for additional field reports where available. Overlapping records may describe the same use.

## Limits

The vB release is distinct from the earlier v0 benchmark hardware. An actuated mouth is not fitted to the fixed-head configuration. Demonstration clips and simulated training are not independent general task-success measurements. Software is Apache-2.0 while other materials use CC BY-NC 4.0; this is not an official Google product or a verified commercial offer.

## Sources

- [Barkour hardware releases and research resources](<https://github.com/google-deepmind/barkour_robot>) · Google DeepMind · Author-described design and workflow; performance not independently reproduced. · README: Hardware; Simulation; Software; Older versions; licence/disclaimer · Checked 2026-12-02
- [Barkour hardware operating precautions](<https://github.com/google-deepmind/barkour_robot/blob/main/docs/getting_started.md>) · Google DeepMind · Developer operating precautions, not independent safety certification. · STO / E-stop; battery insertion and removal · Checked 2026-12-02
