# Stack-chan by Shinya Ishikawa and the Stack-chan community

[whyhumanoid profile](<https://whyhumanoid.com/other-robots/stack-chan/>) · Other Robots · Atlas snapshot 2026-12-18

## Identification

- Version: M5StackChan with CoreS3; SKU K151, or K151-R with remote controller
- Families: Service Robots
- Architecture: Fixed installation (cell or station)
- Website: [Model website](<https://github.com/stack-chan/stack-chan>)

## Tasks and integration

- Tasks: Learn and research, Guide and interact
- Purposes: Education, Research
- Environments: Laboratory, Classroom
- Control: Not recorded
- Human assistance: Users choose compatible hardware, flash/configure the intended firmware and install or author supervised interaction apps. With factory firmware, an M5Stack account and the mobile app are needed to configure the AI agent; the unit can also be driven by remote controller.
- Relationship to humanoids: No relationship stated. No reviewed source establishes operation alongside a separate humanoid robot.

## Reported capabilities

- An expressive desktop robot project with firmware, user-installable MOD apps, printable case designs and board schematics.
- The current standard is M5StackChan CoreS3; distributed firmware also supports specified M5Stack, Core2 and CoreS3 targets.
- Browser tools provide firmware installation, a MOD gallery/simulator and a block editor; target-specific development documentation is published separately.

## Requirements

- Match the supported board and case/actuator arrangement to the chosen firmware target.
- For browser installation use the documented Chrome/Edge WebUSB workflow and a data-capable USB connection; review the factory-firmware restoration route before replacement.

## Availability and terms as reported

Research platform

- M5Stack supplies a preassembled unit as SKU K151 and a package with remote controller as K151-R. Price and stock are not on the documentation page. · As of 2026-12-15 · [Source](<https://docs.m5stack.com/en/StackChan>)

## Cases in the Other Robots atlas

No atlas case explicitly names this model.

See the model profile for additional field reports where available. Overlapping records may describe the same use.

## Limits

Flashing the repository firmware replaces M5Stack’s factory firmware, so their capabilities must not be conflated. The standard configuration is the physical-device validation target; other DIY boards and source-built variants have different constraints. A simulator or installed MOD does not establish general autonomous conversation, identical behaviour on all hardware or current product stock.

## Sources

- [Stack-chan current firmware workflow and supported hardware](<https://github.com/stack-chan/stack-chan>) · Stack-chan community · Author-described design and workflow; performance not independently reproduced. · README: Getting started; factory firmware warning; Web tools; Supported hardware; Repository contents; BibTeX · Checked 2026-12-02
- [StackChan product documentation](<https://docs.m5stack.com/en/StackChan>) · M5Stack · Source statement for the facts added on 2026-12-15; not independently verified. · Description, Includes and Factory Firmware sections · Checked 2026-12-15
