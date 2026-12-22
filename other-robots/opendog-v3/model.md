# openDog V3 by James Bruton / XRobots

[whyhumanoid profile](<https://whyhumanoid.com/other-robots/opendog-v3/>) · Other Robots · Atlas snapshot 2026-12-18

## Identification

- Version: V3
- Families: Legged & Inspection Robots
- Architecture: Legged
- Website: [Model website](<https://github.com/XRobots/openDogV3>)

## Tasks and integration

- Tasks: Learn and research
- Purposes: Education, Research
- Environments: Laboratory, Classroom
- Control: Teleoperated
- Human assistance: An experienced builder fabricates and calibrates the quadruped; an operator enables and supervises remotely commanded movement. The remote has a motor enable switch that must be on for the robot to work.
- Relationship to humanoids: No relationship stated. No reviewed source establishes operation alongside a separate humanoid robot.

## Reported capabilities

- A maker-built quadruped whose V3 repository publishes CAD, control code and a bill of materials.
- The reference uses ODrive motor control and AS5047 encoders in absolute mode, with joint offsets and startup/calibration settings.
- The documented control workflow includes standing, inverse-kinematics body-motion demonstrations and remotely commanded walking.

## Requirements

- Use the V3 mechanical/electronic design and match ODrive configuration, absolute encoders and joint offsets.
- Review the startup, control and calibration procedure for the actual build, including clear movement space and an appropriate stop arrangement.

## Availability and terms as reported

Research platform

- Self-build project: the repository is under MIT. The author calls the bill of materials probably complete, and no price or kit is shown. · As of 2026-12-15 · [Source](<https://github.com/XRobots/openDogV3>)

## Cases in the Other Robots atlas

No atlas case explicitly names this model.

See the model profile for additional field reports where available. Overlapping records may describe the same use.

## Limits

These resources describe openDog V3, not interchangeable configurations for every openDog generation. Remote walking and kinematic demonstrations do not establish general autonomous navigation or independently verified terrain capability. Historical motor settings require engineering review; the repository is not a certified safety or complete commissioning procedure.

## Sources

- [openDog V3 design and control notes](<https://github.com/XRobots/openDogV3>) · James Bruton / XRobots · Author-described design and workflow; performance not independently reproduced. · README: CAD and BOM; encoder/ODrive configuration; startup and controller menu; walking · Checked 2026-12-02
