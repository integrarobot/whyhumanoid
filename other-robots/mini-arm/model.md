# Mini-Arm by Jonathan Shulgach

[whyhumanoid profile](<https://whyhumanoid.com/other-robots/mini-arm/>) · Other Robots · Atlas snapshot 2026-12-18

## Identification

- Version: Not recorded
- Families: Robot Arms & Workcells
- Architecture: Fixed robot arm
- Website: [Model website](<https://github.com/Jshulgach/Mini-Arm>)

## Tasks and integration

- Tasks: Learn and research, Manipulate
- Purposes: Education, Research
- Environments: Laboratory, Classroom
- Control: Not recorded
- Human assistance: Users assemble and calibrate the arm, install matching firmware and command or supervise motion from a host computer.
- Relationship to humanoids: No relationship stated. No reviewed source establishes operation alongside a separate humanoid robot.

## Reported capabilities

- A compact six-degree-of-freedom printed arm, derived from the author’s separate Desktop-Arm project.
- The current README describes CircuitPython firmware for a Raspberry Pi Pico/Pico 2, an onboard inverse-kinematics solver and host serial/Python control.
- The repository documents command-line control, a Python client, Xbox teleoperation examples and ROS 2/RViz visualisation resources.

## Requirements

- Match the hardware/servo wiring to the selected Pico firmware and control package.
- Use the documented command set and verify the actual command status, controller and host-platform compatibility before movement.

## Availability and terms as reported

Research platform

- Self-build project: the author states a total parts cost of 100 USD or less, undated. The repository is under MPL-2.0 and shows no assembled unit for sale. · As of 2026-12-15 · [Source](<https://github.com/Jshulgach/Mini-Arm>)

## Cases in the Other Robots atlas

No atlas case explicitly names this model.

See the model profile for additional field reports where available. Overlapping records may describe the same use.

## Limits

The CAD animation explicitly demonstrates kinematics, not physical hardware, dynamics or collision behaviour. Several commands are marked disabled and multimodal agent integration remains TBD; these are not finished capabilities. Historic cost/weight claims and licence badges should not be treated as independently checked specifications or complete licensing terms. Not every Pico/OS combination is verified.

## Sources

- [Mini-Arm controller and documented examples](<https://github.com/Jshulgach/Mini-Arm>) · Jonathan Shulgach · Author-described hardware and workflow; performance not independently reproduced. · README: animation caveat; features; Repository Structure; Firmware Setup; Available Commands; Examples; TBD; License · Checked 2026-12-02
