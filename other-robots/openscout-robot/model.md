# OpenScout Robot by OpenScout project / cbedio

[whyhumanoid profile](<https://whyhumanoid.com/other-robots/openscout-robot/>) · Other Robots · Atlas snapshot 2026-12-18

## Identification

- Version: Not recorded
- Families: Transport & Logistics Robots
- Architecture: Wheeled mobile base
- Website: [Model website](<https://github.com/cbedio/OpenScout>)

## Tasks and integration

- Tasks: Learn and research
- Purposes: Education, Research
- Environments: Laboratory, Classroom
- Control: Teleoperated
- Human assistance: A builder configures the chassis and electronics; an operator drives the documented baseline through RF teleoperation.
- Relationship to humanoids: No relationship stated. No reviewed source establishes operation alongside a separate humanoid robot.

## Reported capabilities

- A modular wheeled research platform using aluminium extrusion, with a documented articulated chassis option for uneven ground.
- The reference guide uses four geared motors with encoders and an Arduino Mega to handle RF receiver and motor-control signals.
- The README states that its baseline provides Wizard-of-Oz teleoperation and controlled differential drive; CAD, schematics and an assembly manual are linked.

## Requirements

- Choose one supported chassis configuration and its matching mechanical assembly/BOM.
- Configure the Arduino, receiver, motor controllers and encoders, then validate controlled driving before adding autonomous software.

## Availability and terms as reported

Research platform

- Self-build project: the authors state a build cost of 350 USD; the parts depend on the chosen configuration. Licences: GPL-3.0, CERN-OHL-W and CC BY-SA. · As of 2026-12-15 · [Source](<https://github.com/cbedio/OpenScout>)

## Cases in the Other Robots atlas

No atlas case explicitly names this model.

See the model profile for additional field reports where available. Overlapping records may describe the same use.

## Limits

Delivery, survey and agricultural uses are example applications, not verified autonomous deployments. ROS/ROS 2 badges do not override the README’s explicit description of future integration work. The claimed 15 kg payload and terrain demonstration lack an independently checked operating envelope here. Actual components, stock and total cost depend on the chosen chassis configuration.

## Sources

- [OpenScout baseline platform and expansion scope](<https://github.com/cbedio/OpenScout>) · OpenScout project · Author-described hardware and workflow; performance not independently reproduced. · README: An Open Source Hardware Mobile Robot; Demonstration; Getting started; Assembly Tutorial · Checked 2026-12-02
