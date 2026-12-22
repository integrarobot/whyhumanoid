# Stanford Doggo by Stanford Student Robotics / Nathan Kau and contributors

[whyhumanoid profile](<https://whyhumanoid.com/other-robots/stanford-doggo/>) · Other Robots · Atlas snapshot 2026-12-18

## Identification

- Version: Not recorded
- Families: Legged & Inspection Robots
- Architecture: Legged
- Website: [Model website](<https://github.com/Nate711/StanfordDoggoProject>)

## Tasks and integration

- Tasks: Learn and research
- Purposes: Education, Research
- Environments: Laboratory, Classroom
- Control: Teleoperated
- Human assistance: Experienced builders fabricate, flash and calibrate the original mechanism; an operator selects and supervises locomotion states.
- Relationship to humanoids: No relationship stated. No reviewed source establishes operation alongside a separate humanoid robot.

## Reported capabilities

- An open quadruped research platform using belt-driven leg linkages, brushless motors and encoder feedback.
- Its original control architecture combines four ODrive motor controllers, a central Teensy and wireless XBee commands selecting locomotion states.
- The project links CAD, fabrication/BOM resources and custom firmware; described behaviours include trotting and jumping with programmed leg trajectories and lower-level motor control.

## Requirements

- Use the Doggo-specific mechanical design, firmware/submodules and compatible ODrive/Teensy/encoder hardware.
- Follow the documented calibration and stop/power arrangement, and account for the explicit end of project support before attempting a build.

## Availability and terms as reported

Research platform

- Self-build project: the repository is under MIT and links a work-in-progress bill of materials. The authors have stopped supporting the project and show no kit for sale. · As of 2026-12-15 · [Source](<https://github.com/Nate711/StanfordDoggoProject>)

## Cases in the Other Robots atlas

No atlas case explicitly names this model.

See the model profile for additional field reports where available. Overlapping records may describe the same use.

## Limits

The README carries an explicit end-of-life/support notice and redirects new work to Pupper v3. Specifications in that Pupper announcement are not Doggo specifications. Historical agility/record claims are not current independently validated comparisons. This is not a general autonomous navigator, and the original custom firmware/calibration workflow is not guaranteed compatible with present replacement components.

## Sources

- [Stanford Doggo original design and end-of-life notice](<https://github.com/Nate711/StanfordDoggoProject>) · Stanford Doggo project · Author-described design and workflow; performance not independently reproduced. · README: End-of-life notice; Overview of Stanford Doggo; Building Doggo; Doggo Software; control and hardware notes · Checked 2026-12-02
