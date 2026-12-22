# CUBOTino autonomous by Andrea Favero

[whyhumanoid profile](<https://whyhumanoid.com/other-robots/cubotino-autonomous/>) · Other Robots · Atlas snapshot 2026-12-18

## Identification

- Version: Not recorded
- Families: Robot Arms & Workcells
- Architecture: Fixed installation (cell or station)
- Website: [Model website](<https://github.com/AndreaFavero71/cubotino>)

## Tasks and integration

- Tasks: Learn and research, Manipulate
- Purposes: Education, Research
- Environments: Laboratory, Classroom
- Control: Autonomous within a defined area and task
- Human assistance: The builder assembles and tunes the mechanism/camera; a user places a compatible cube and starts supervised solving.
- Relationship to humanoids: No relationship stated. No reviewed source establishes operation alongside a separate humanoid robot.

## Reported capabilities

- A dedicated printed mechanism for solving a Rubik’s Cube using Raspberry Pi software, a camera and two servos.
- The author’s guide lists Pi Zero 2 W and alternative Pi/camera configurations, with a display, lighting and a compatible cube.
- The repository documents installation, graphical servo tuning and a Python solving program; its current instructions cover Raspberry Pi OS through version 13.

## Requirements

- Follow the author guide for matched Pi, camera, two servos, power, lighting and GUI/remote-access setup.
- Tune servo travel and camera settings; the cited guide specifies cubes with sides between 56.0 and 57.5 mm.
- With a Pi Zero 2 W, use the RealVNC option for the graphical tuning steps; Raspberry Pi Connect suits a Raspberry Pi 4 or 5.

## Availability and terms as reported

Research platform

- Self-build project: the repository is under CC BY 4.0 and asks users to build the robot themselves; it shows no price or assembled unit. · As of 2026-12-15 · [Source](<https://github.com/AndreaFavero71/cubotino>)

## Cases in the Other Robots atlas

No atlas case explicitly names this model.

See the model profile for additional field reports where available. Overlapping records may describe the same use.

## Limits

Autonomy is limited to the configured cube-solving task after a person loads the cube and tunes the system. CUBOTino autonomous is distinct from other CUBOTino variants. Camera/servo/OS combinations need their own settings; no solve-time guarantee, arbitrary-cube compatibility or current kit supply is established here.

## Sources

- [CUBOTino autonomous installation and tuning](<https://github.com/AndreaFavero71/cubotino>) · Andrea Favero · Author-described hardware and workflow; performance not independently reproduced. · README: How to use; Build the robot; Tuning; Executing manually · Checked 2026-12-02
- [CUBOTino autonomous author build guide, 2026-11-08](<https://github.com/AndreaFavero71/cubotino/blob/main/doc/How_to_make_CUBOTino_autonomous_robot_20261108.pdf>) · Andrea Favero · Author-described hardware and workflow; performance not independently reproduced. · PDF pages 5-6: supplies and cube dimensions; Alternative PiCamera versions; Tuning chapters · Checked 2026-12-02
