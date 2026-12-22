# MuSHR by University of Washington Personal Robotics Lab

[whyhumanoid profile](<https://whyhumanoid.com/other-robots/mushr/>) · Other Robots · Atlas snapshot 2026-12-18

## Identification

- Version: Not recorded
- Families: Transport & Logistics Robots
- Architecture: Wheeled mobile base
- Website: [Model website](<https://mushr.io/>)

## Tasks and integration

- Tasks: Learn and research
- Purposes: Education, Research
- Environments: Laboratory, Classroom
- Control: Not recorded
- Human assistance: Researchers build and configure the car; an operator supervises physical trials and uses the documented teleoperation controls.
- Relationship to humanoids: No relationship stated. No reviewed source establishes operation alongside a humanoid.

## Reported capabilities

- The Multi-agent System for non-Holonomic Racing is a hardware/software platform for mobile robotics and autonomous-vehicle research and teaching.
- The official site provides a ROS-based simulator and tutorials for teleoperation, navigation and multi-car planning.
- The physical build guide documents a Jetson Nano reference with VESC motor control, steering servo, LiDAR and camera installation.

## Requirements

- Match chassis, controller, power, compute and sensors to one build guide.
- Install the corresponding software/drivers and configure the wireless controller, including its documented hold-to-drive control.

## Availability and terms as reported

Research platform

- Self-build project: the MuSHR page gives a component cost of 610 USD for the base car without sensing and around 930 USD fully equipped. The figures are undated and cover parts, not an assembled car. · As of 2026-12-15 · [Source](<https://mushr.io/>)

## Cases in the Other Robots atlas

No atlas case explicitly names this model.

See the model profile for additional field reports where available. Overlapping records may describe the same use.

## Limits

The Jetson Nano build guide and broader project homepage describe configurations at different levels; component, motor and sensor choices must be reconciled for a real build. Simulation and tutorial navigation are not validated road autonomy. Historic BOM totals and chassis speed claims are not a current full-system quote or safe operating speed.

## Sources

- [MuSHR research and teaching platform](<https://mushr.io/>) · UW Personal Robotics Lab · Author-described design and workflow; performance not independently reproduced. · Overview; simulator; tutorials; sensing; classroom background · Checked 2026-12-02
- [MuSHR Jetson Nano build reference](<https://mushr.io/hardware/build_instructions/>) · UW Personal Robotics Lab · Author-described design and workflow; performance not independently reproduced. · Build stages; VESC; LiDAR; Nano; cameras; software; Teleoperate the Robot · Checked 2026-12-02
