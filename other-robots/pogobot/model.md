# Pogobot by Pogobot project

[whyhumanoid profile](<https://whyhumanoid.com/other-robots/pogobot/>) · Other Robots · Atlas snapshot 2026-12-18

## Identification

- Version: Hardware V3; software history up to V2.4
- Families: Service Robots
- Architecture: Not recorded
- Website: [Model website](<https://github.com/nekonaute/pogobot>)

## Tasks and integration

- Tasks: Learn and research
- Purposes: Research
- Environments: Laboratory
- Control: Not recorded
- Human assistance: Researchers assemble/program compatible robots, configure the user SDK and supervise controlled swarm experiments.
- Relationship to humanoids: No relationship stated. No reviewed source establishes operation alongside a separate humanoid robot.

## Reported capabilities

- A small open-hardware platform for swarm experiments in collective behaviour and social learning.
- Its head combines an iCE40UP5K FPGA/softcore processor, IMU, infrared communication and an LED; the belly provides motor control, battery regulation and further LEDs.
- The repository publishes KiCad hardware, printable assembly parts and expert gateware/software resources, while user-space development is directed to a separate SDK.

## Requirements

- Match the head/belly hardware revision, power system and assembly documentation.
- Use the linked user SDK for user-space programs, or the expert build instructions for gateware/bootloader development; keep hardware and software versions distinct.

## Availability and terms as reported

Research platform

No terms recorded.

## Cases in the Other Robots atlas

No atlas case explicitly names this model.

See the model profile for additional field reports where available. Overlapping records may describe the same use.

## Limits

Hardware and software version numbers are separate: the history lists V3 hardware with multiple V1/V2 software revisions. Swarm-research scope does not establish a particular collective algorithm, navigation accuracy or autonomous deployment outcome. Board manufacture, programming and compatible SDK setup remain user work; current kit stock and complete cost are not established.

## Sources

- [Pogobot architecture, resources and version history](<https://github.com/nekonaute/pogobot>) · Pogobot project · Author-described design and workflow; performance not independently reproduced. · Readme.md: Overview; Git description; Shortcuts; Extended Universe; Project History · Checked 2026-12-02
