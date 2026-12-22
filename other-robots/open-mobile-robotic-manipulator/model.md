# Open Mobile Robotic Manipulator by MilosRasic98

[whyhumanoid profile](<https://whyhumanoid.com/other-robots/open-mobile-robotic-manipulator/>) · Other Robots · Atlas snapshot 2026-12-18

## Identification

- Version: Stage 1
- Families: Mobile Manipulators
- Architecture: Wheeled base with arm
- Website: [Model website](<https://github.com/MilosRasic98/OpenMobileRoboticManipulator>)

## Tasks and integration

- Tasks: Learn and research, Manipulate
- Purposes: Education, Research
- Environments: Laboratory, Classroom
- Control: Teleoperated
- Human assistance: The operator drives the base and commands arm TCP motion; the builder assembles, configures and supervises the system.
- Relationship to humanoids: No relationship stated. No reviewed source establishes operation alongside a separate humanoid robot.

## Reported capabilities

- The published Stage 1 combines a four-wheel-drive base and a five-degree-of-freedom servo arm.
- An NXP FRDM RW612 board receives Wi-Fi commands from a laptop/Xbox-style controller; a PCA9685 drives arm servos and two L298N wheel-motor drivers.
- CAD, wiring/BOM resources, MCU firmware and host Python control/kinematics visualisation are organised in the repository.

## Requirements

- Match the Stage 1 electronics, actuators, printed mounts, extrusion frame and power setup.
- Follow the author’s supervision/emergency-stop advice and validate the real motion before attempting practical tasks.
- The author powers the robot from a 12 V drill battery through an emergency switch; plan an equivalent supply and cut-off.

## Availability and terms as reported

Research platform

- Self-build project: the repository is under GPL-3.0 and publishes CAD, firmware and control scripts; it shows no price or assembled unit. · As of 2026-12-15 · [Source](<https://github.com/MilosRasic98/OpenMobileRoboticManipulator>)

## Cases in the Other Robots atlas

No atlas case explicitly names this model.

See the model profile for additional field reports where available. Overlapping records may describe the same use.

## Limits

Stage 1 is teleoperated. Wheel odometry, autonomous sensors, battery-management improvements and smoother arm path planning are listed as future work. The author reports jittery motion and a food-spilling practical trial; these do not establish reliable household assistance. Payload, runtime and independent task success are not established.

## Sources

- [Open Mobile Robotic Manipulator Stage 1](<https://github.com/MilosRasic98/OpenMobileRoboticManipulator>) · MilosRasic98 · Author-described hardware and workflow; performance not independently reproduced. · README: Electronics; Mechanics; Control & Software; Practical Test; What’s Next; Disclaimer · Checked 2026-12-02
