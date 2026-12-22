# COSI Measure by Open Source Imaging Initiative and COSI Measure contributors

[whyhumanoid profile](<https://whyhumanoid.com/other-robots/cosi-measure/>) · Other Robots · Atlas snapshot 2026-12-18

## Identification

- Version: v2.0 is the latest stable release named in the README; development of v2.0.x continues on GitLab.
- Families: Robot Arms & Workcells
- Architecture: Cartesian or gantry system
- Website: [Model website](<https://gitlab.com/osii/tools/cosi-measure/>)

## Tasks and integration

- Tasks: Learn and research, Inspect
- Purposes: Research
- Environments: Laboratory
- Control: Programmed sequence
- Human assistance: Researchers assemble/calibrate the gantry, integrate a suitable probe and configure measurement paths and data acquisition.
- Relationship to humanoids: No relationship stated. No reviewed source establishes operation alongside a separate humanoid robot.

## Reported capabilities

- An open three-axis positioning system that can carry measurement probes to map static or dynamic fields such as magnetic fields or temperature.
- The documented v2 reference includes a standalone motion system, inductive limit switches, an emergency stop and a Python GUI.
- The original GitHub repository explicitly redirects new development to GitLab; the current GitLab README still points to GitHub for the stable v2.0 release.
- The project lists a working volume of 53 x 53 x 64 cm, positioning error below 1 mm and a maximum load of about 20 kg.

## Requirements

- Choose a coherent release and consult the current GitLab development tree plus the referenced stable-release documents.
- Match probe, mounting, motion control, GUI and data-acquisition setup; evaluate the particular measurement environment before use.

## Availability and terms as reported

Research platform

- Self-build project: the project estimates material costs of about 2000 EUR. Licence: CERN Open Hardware Licence Version 2, Weakly Reciprocal. · As of 2026-12-15 · [Source](<https://github.com/opensourceimaging/cosi-measure>)

## Cases in the Other Robots atlas

No atlas case explicitly names this model.

See the model profile for additional field reports where available. Overlapping records may describe the same use.

## Limits

This profile describes the documented measurement platform, not a medical treatment device or a validated CNC/3D-printing upgrade. The old GitHub tree is deprecated; that does not prove the project is discontinued. Positioning/load/force claims are not independently validated here, and a scientific application does not establish clinical certification or compatibility with every sensor.

## Sources

- [COSI Measure documented design and repository migration](<https://github.com/opensourceimaging/cosi-measure>) · COSI Measure / Open Source Imaging Initiative · Historical documented system and explicit migration notice, not current commissioning evidence. · README: deprecation notice; Description; System specifications; Versions and Branches · Checked 2026-12-02
- [COSI Measure current development repository](<https://gitlab.com/osii/tools/cosi-measure/>) · Open Source Imaging Initiative · Author-described hardware and workflow; performance not independently reproduced. · README: Versions and Branches; stable release v2.0 remains hosted on GitHub · Checked 2026-12-02
