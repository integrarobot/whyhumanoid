# Open Duck Mini v2 by Antoine Pirrone and Open Duck contributors

[whyhumanoid profile](<https://whyhumanoid.com/other-robots/open-duck-mini-v2/>) · Other Robots · Atlas snapshot 2026-12-18

## Identification

- Version: v2
- Families: Legged & Inspection Robots
- Architecture: Legged
- Website: [Model website](<https://github.com/apirrone/Open_Duck_Mini/tree/v2>)

## Tasks and integration

- Tasks: Learn and research
- Purposes: Education, Research
- Environments: Laboratory, Classroom
- Control: Teleoperated
- Human assistance: Builders assemble and calibrate the robot; an operator starts, pauses and commands the documented walking setup.
- Relationship to humanoids: No relationship stated. No reviewed source establishes operation alongside a humanoid.

## Reported capabilities

- The v2 project describes a miniature biped approximately 42 cm tall with its legs extended.
- The authors publish CAD, printing/assembly guides and simulation-to-hardware walking-policy resources.
- The runtime documents Raspberry Pi Zero 2 W setup, motor/IMU checks, joint offsets and gamepad control of walking.

## Requirements

- Match the v2 hardware, runtime and walking policy; validate IMU orientation and joint offsets.
- For the documented reference runtime, use the specified Pi/OS and separately configure any installed accessories.

## Availability and terms as reported

Research platform

- Apache-2.0 project. The authors say the full bill of materials should cost under USD 400; it is a self-build estimate. · As of 2026-12-15 · [Source](<https://github.com/apirrone/Open_Duck_Mini/tree/v2>)

## Cases in the Other Robots atlas

No atlas case explicitly names this model.

See the model profile for additional field reports where available. Overlapping records may describe the same use.

## Limits

A DIY research build, not a Disney product or independently tested walking robot. Published build guidance contains incomplete/outdated sections; expression accessories are configuration-dependent. The optional prebuilt image uses a community runtime fork, not an unchanged copy of the upstream runtime.

## Sources

- [Open Duck Mini v2 hardware and learning project](<https://github.com/apirrone/Open_Duck_Mini/tree/v2>) · Antoine Pirrone and contributors · Developer-described hardware, files and workflow; not independently reproduced performance. · README: dimensions; CAD; RL resources; build/assembly guides; runtime · Checked 2026-12-02
- [Open Duck Mini v2 embedded runtime](<https://github.com/apirrone/Open_Duck_Mini_Runtime/tree/v2>) · Antoine Pirrone and contributors · Developer-described hardware, files and workflow; not independently reproduced performance. · Prebuilt-image caveat; Pi Zero 2 W setup; IMU/motor tests; offsets; walking · Checked 2026-12-02
