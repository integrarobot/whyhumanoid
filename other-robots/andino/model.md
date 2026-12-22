# Andino by Ekumen

[whyhumanoid profile](<https://whyhumanoid.com/other-robots/andino/>) · Other Robots · Atlas snapshot 2026-12-18

## Identification

- Version: Not recorded
- Families: Transport & Logistics Robots
- Architecture: Wheeled mobile base
- Website: [Model website](<https://github.com/Ekumen-OS/andino>)

## Tasks and integration

- Tasks: Learn and research
- Purposes: Education, Research
- Environments: Laboratory, Classroom
- Control: Not recorded
- Human assistance: Builders assemble and configure the base; learners calibrate and supervise driving, mapping and navigation exercises.
- Relationship to humanoids: No relationship stated. No reviewed source establishes operation alongside a separate humanoid robot.

## Reported capabilities

- An open differential-drive ROS 2 platform designed for learning and customisation.
- Its packages separate real-robot bringup, microcontroller firmware, URDF, the ros2\_control hardware interface and differential-drive/joint-state controllers.
- The repository includes SLAM support and a Nav2-based navigation stack, with assembly documentation and links to separate simulator integrations.

## Requirements

- Follow andino\_hardware assembly instructions and match the onboard computer, low-level hardware and firmware.
- Select the documented Humble/Ubuntu 22.04 or Jazzy/Ubuntu 24.04 environment, install dependencies and use the matching real-robot launch setup.
- ROS 2 packages can also be installed as released binaries for Humble and Jazzy instead of building from source.

## Availability and terms as reported

Research platform

- Self-build project: the repository directs users to assembly instructions and shows no kit price. Confirm the licence in the repository files before reuse. · As of 2026-12-15 · [Source](<https://github.com/Ekumen-OS/andino>)

## Cases in the Other Robots atlas

No atlas case explicitly names this model.

See the model profile for additional field reports where available. Overlapping records may describe the same use.

## Limits

Navigation packages are development resources, not independently verified autonomous deployment results. Simulator integrations are separate projects and do not guarantee identical physical behaviour. Low-cost positioning does not establish a current complete build price, kit stock, payload or industrial safety rating.

## Sources

- [Andino educational platform and software structure](<https://github.com/Ekumen-OS/andino>) · Ekumen · Author-described design and workflow; performance not independently reproduced. · README: introduction; Package Summary; Related projects; Robot Assembly; Installation and Platforms · Checked 2026-12-02
