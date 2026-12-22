# Arduinobot by Antonio Brandi

[whyhumanoid profile](<https://whyhumanoid.com/other-robots/arduinobot/>) · Other Robots · Atlas snapshot 2026-12-18

## Identification

- Version: Not recorded
- Families: Robot Arms & Workcells
- Architecture: Fixed robot arm
- Website: [Model website](<https://github.com/AntoBrandi/Arduino-Bot>)

## Tasks and integration

- Tasks: Learn and research, Manipulate
- Purposes: Education, Research
- Environments: Laboratory, Classroom
- Control: Not recorded
- Human assistance: A learner assembles and configures the arm, loads matching Arduino firmware and supervises commanded or planned motion.
- Relationship to humanoids: No relationship stated. No reviewed source establishes operation alongside a separate humanoid robot.

## Reported capabilities

- An open printed robot arm used to teach ROS 2 manipulation, with physical-robot and Gazebo simulation workflows.
- The project provides Arduino actuator firmware, a ros2\_control hardware interface, a URDF and MoveIt 2 configuration/launch files.
- Python/C++ examples, custom messages and a separate Alexa remote interface are included in the repository.

## Requirements

- Use the documented Ubuntu 22.04/ROS 2 Humble or Ubuntu 24.04/ROS 2 Jazzy environment and required serial/Python dependencies.
- Match hardware, firmware and MoveIt/controller configuration; check external service requirements before attempting the optional voice interface.

## Availability and terms as reported

Research platform

- Self-build project: the repository is under Apache-2.0 and supports the author's manipulators course. It shows no kit price. · As of 2026-12-15 · [Source](<https://github.com/AntoBrandi/Arduino-Bot>)

## Cases in the Other Robots atlas

No atlas case explicitly names this model.

See the model profile for additional field reports where available. Overlapping records may describe the same use.

## Limits

This arm is distinct from the same author’s Bumperbot mobile platform. A MoveIt configuration or voice-interface package does not establish general task autonomy or a working hosted voice service. Simulation does not validate real motion; payload, repeatability, current kit supply and total cost are not independently established.

## Sources

- [Arduinobot manipulator packages and installation](<https://github.com/AntoBrandi/Arduino-Bot>) · Antonio Brandi · Author-described design and workflow; performance not independently reproduced. · README: introduction; Features; Usage; Prerequisites; Installation · Checked 2026-12-02
