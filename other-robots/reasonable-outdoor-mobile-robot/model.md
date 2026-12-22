# Reasonable Outdoor Mobile Robot by hijimasa

[whyhumanoid profile](<https://whyhumanoid.com/other-robots/reasonable-outdoor-mobile-robot/>) · Other Robots · Atlas snapshot 2026-12-18

## Identification

- Version: Not recorded
- Families: Transport & Logistics Robots
- Architecture: Wheeled mobile base
- Website: [Model website](<https://github.com/hijimasa/reasonable-outdoor-mobile-robot>)

## Tasks and integration

- Tasks: Learn and research
- Purposes: Education, Research
- Environments: Laboratory
- Control: Not recorded
- Human assistance: An experienced builder assembles and tunes the base, checks motor firmware and supervises experimental driving and controller integration.
- Relationship to humanoids: No relationship stated. No reviewed source establishes operation alongside a separate humanoid robot.

## Reported capabilities

- An experimental outdoor mobile base intended for personal robotics challenge projects.
- The reference uses DirectDriveTech wheel motors and two 12 V lead-acid batteries in series, with an Arduino motor controller independent of the control PC.
- The author provides CAD, printable parts, wiring, BOM and motor-controller resources, and links separate ROS and ROS 2 controller repositories.

## Requirements

- Match the CAD/BOM, motor firmware, Arduino controller, battery wiring and independent stop arrangement.
- Review the documented firmware/control warning and validate robot-specific tuning before any challenge or navigation experiment.

## Availability and terms as reported

Research platform

- Self-build project: the author reports material costs of about 200,000 JPY, undated. Licence: MIT. Use is at the builder's own risk. · As of 2026-12-15 · [Source](<https://github.com/hijimasa/reasonable-outdoor-mobile-robot>)

## Cases in the Other Robots atlas

No atlas case explicitly names this model.

See the model profile for additional field reports where available. Overlapping records may describe the same use.

## Limits

The author explicitly states that the robot was not designed to a safety standard; the independent stop circuit does not establish certification. A warning describes severe oscillation with speed feedback on older M1502D\_211 motor firmware and a project-specific control workaround. Autonomous outdoor performance, present component availability and a current total build price are not verified.

## Sources

- [Reasonable Outdoor Mobile Robot reference build and warnings](<https://github.com/hijimasa/reasonable-outdoor-mobile-robot>) · hijimasa · Author-described design and workflow; performance not independently reproduced. · Japanese README: overview; safety caveat; motor firmware warning; repository contents and ROS driver links · Checked 2026-12-02
