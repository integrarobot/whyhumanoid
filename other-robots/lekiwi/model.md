# LeKiwi by SIGRobotics-UIUC and LeRobot contributors

[whyhumanoid profile](<https://whyhumanoid.com/other-robots/lekiwi/>) · Other Robots · Atlas snapshot 2026-12-18

## Identification

- Version: v1 reference with SO-ARM101 arm
- Families: Mobile Manipulators
- Architecture: Wheeled base with arm
- Website: [Model website](<https://github.com/SIGRobotics-UIUC/LeKiwi>)

## Tasks and integration

- Tasks: Learn and research, Manipulate
- Purposes: Education, Research
- Environments: Laboratory, Classroom
- Control: Teleoperated
- Human assistance: An operator drives the base and moves a leader arm; developers collect demonstrations and supervise policy trials.
- Relationship to humanoids: No relationship stated. No reviewed source establishes operation alongside a humanoid.

## Reported capabilities

- The v1 reference combines a three-omniwheel base, Raspberry Pi 5, workspace/wrist cameras and an SO-ARM101 arm.
- The authors publish CAD, URDF, bill of materials and assembly resources, with distinct wired and battery-powered options.
- LeRobot documents keyboard base commands, leader-arm teleoperation, dataset recording, replay and policy-evaluation workflows.

## Requirements

- Build and calibrate the selected arm/base combination with matching power and motor IDs.
- Use suitable host/Pi software, camera connections and network setup for the documented workflow.

## Availability and terms as reported

Research platform

- Apache-2.0 project. Its bill of materials totals USD 482 (12 V) or USD 499 (5 V) for the mobile manipulator and USD 248 to 251.50 for the battery base alone; these are author estimates before shipping. · As of 2026-12-15 · [Source](<https://raw.githubusercontent.com/SIGRobotics-UIUC/LeKiwi/main/BOM.md>)

## Cases in the Other Robots atlas

No atlas case explicitly names this model.

See the model profile for additional field reports where available. Overlapping records may describe the same use.

## Limits

This profile covers the documented v1 reference, not the separate Dynamixel/Koch variant or every supplier kit. Software examples are not independently verified autonomous task performance. Power, motors, calibration and software revision must match the chosen build.

## Sources

- [LeKiwi v1 hardware reference](<https://github.com/SIGRobotics-UIUC/LeKiwi>) · SIGRobotics-UIUC · Developer-described hardware, files and workflow; not independently reproduced performance. · README: version 1; Hardware Design; software goals; Dynamixel variant · Checked 2026-12-02
- [LeKiwi setup and learning workflows](<https://huggingface.co/docs/lerobot/main/en/lekiwi>) · Hugging Face LeRobot · Developer-described hardware, files and workflow; not independently reproduced performance. · Assembly; motor configuration; calibration; Teleoperate; Record; Replay; Evaluate · Checked 2026-12-02
- [LeKiwi bill of materials](<https://raw.githubusercontent.com/SIGRobotics-UIUC/LeKiwi/main/BOM.md>) · SIGRobotics UIUC · project cost estimate · Cost table · Checked 2026-12-15
