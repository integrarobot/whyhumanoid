# K-bot by K-Scale Labs

[Canonical robot page](https://whyhumanoid.com/humanoids/k-scale-labs-k-bot-46/) · [Method](https://whyhumanoid.com/method/)

Catalogue snapshot: 2026-12-31. Catalogue entries report what their sources say. Check the original source, date, model and test conditions. Missing values are left blank or marked as unknown.

## Before comparing

Verify K-Scale repositories and announcement before reserving; shop domain failed to resolve. For an independent build: the custom power board has no public schematic, PCB or firmware, and URDF masses sum to 36.7 kg vs the 34 kg launch figure

## Specifications

- **Height (cm)**: 140
- **Weight (kg)**: 34
- **Payload or carry (kg)**: 10
- **Runtime (hours)**: 4
- **Walking speed (km/h)**: Not disclosed
- **Running speed (km/h)**: Not disclosed
- **Unveiled**: 2025 (K-Bot public launch)
- **Platform and mobility**: Bipedal open-hardware humanoid; K-Bot. Open-source status does not replace its locomotion category.
- **Degrees of freedom and grippers**: 20 actuated DoF per the docs actuator table (secondary source)
- **Sensors and compute**: Raspberry Pi 5; cameras, microphones and head sensor array (secondary source)
- **Battery and charging**: Swappable battery; runtime up to 4 h (secondary source)
- **Software**: K-OS open-source stack
- **Voice**: Not disclosed
- **Clothed**: No
- **Autonomy and supervision**: VR teleoperation with Meta Quest is published as open code; trained policies are not in the public repositories (secondary source)

## Market

- **Price and availability**: Discontinued: K-Scale cancelled pre-orders, refunded deposits and laid off most staff on 2025-11-04 (humanoidrobots.systems). Launch price was USD 8,999 for the first 100 units
- **B2B clients**: Researchers, developers, hobbyists

## Company

- **Company country**: USA
- **Listing**: Ceased operations (2025-11)
- **Valuation**: Not verified
- **Rounds**: 4,750,000.00 \[historical; source unverified\]
- **Investors**: Y Combinator, GFT Ventures, Pioneer Fund, AI Grant, Lux Capital, OpenAI nonprofit \[historical; source unverified\]
- **Careers**: Not found

[Company profile](https://whyhumanoid.com/companies/k-scale-labs/)

- [Website](<https://shop.kscale.dev/>)
- [X](<https://x.com/kscalelabs>)
- [LinkedIn](<https://www.linkedin.com/company/kscale/>)

## Sources and checks

- **Initial review**: 2026-10-29
- **Latest dated source note (may cover one field)**: 2026-12-15
- **Checks recorded**: Funding verification pending; Specifications / identity reviewed (limitations in notes)
- **Model identity**: K-Bot; commercial status pending primary-source verification
- 2026-11-19 | Added: LinkedIn | LinkedIn company page found via web search (slug and company description match official site)
- 2026-11-23 | Platform / mobility only reviewed: Manufacturer hardware repository and actuator wiring diagram https://docs.kscale.dev/assets/files/kbot\_wiring-2050d8f261272e568e30bbf04f744f83.pdf show articulated legs. | https://github.com/kscalelabs/kbot
- 2026-12-03 | Introduction-date review | 2025 | Ali Kuwajerwala, K-Scale engineer | K-Bot public launch | https://www.alihkw.com/news/ | Scope: Engineer project chronology dates public K-Bot release 1 July 2025; exact earliest teaser day not established, year retained.
- 2026-12-15 | Updated: Price / availability, DoF / grippers, Sensors / compute, Battery / charging, Autonomy / supervision, Buyer checks | https://www.humanoidrobots.systems/kscale/kbot
- <https://www.humanoidrobots.systems/kscale/kbot>
- <https://shop.kscale.dev/>
- <https://docs.kscale.dev/assets/files/kbot_wiring-2050d8f261272e568e30bbf04f744f83.pdf>
- <https://github.com/kscalelabs/kbot>
- <https://www.alihkw.com/news/>

## Per-attribute verification

Standard: 1.0.0. The whole profile is not certified. Reported payload and runtime claims remain unclassified until evidence establishes the metric and conditions.

HRL: Pending audit.

- **Sustained bilateral payload**: not_disclosed kg; verification_tier=Pending_Audit; verified_at=null; conditions=not_disclosed.

- **Peak bilateral payload**: not_disclosed kg; verification_tier=Pending_Audit; verified_at=null; conditions=not_disclosed.

- **Single-arm payload**: not_disclosed kg; verification_tier=Pending_Audit; verified_at=null; conditions=not_disclosed.

- **Unclassified payload claim**: not_disclosed kg; verification_tier=Pending_Audit; verified_at=null; conditions=not_disclosed.

- **Payload test conditions**: not_disclosed; verification_tier=Pending_Audit; verified_at=null; conditions=not_disclosed.

- **Idle or light-duty runtime**: not_disclosed h; verification_tier=Pending_Audit; verified_at=null; conditions=not_disclosed.

- **Runtime under rated load**: not_disclosed h; verification_tier=Pending_Audit; verified_at=null; conditions=not_disclosed.

- **Unclassified runtime claim**: not_disclosed h; verification_tier=Pending_Audit; verified_at=null; conditions=not_disclosed.

- **Charging time**: not_disclosed h; verification_tier=Pending_Audit; verified_at=null; conditions=not_disclosed.

- **Battery swap mechanism**: not_disclosed; verification_tier=Pending_Audit; verified_at=null; conditions=not_disclosed.

- **Battery swap time**: not_disclosed min; verification_tier=Pending_Audit; verified_at=null; conditions=not_disclosed.

- **Task autonomy level**: not_disclosed; verification_tier=Pending_Audit; verified_at=null; conditions=not_disclosed.

- **Task success rate**: not_disclosed %; verification_tier=Pending_Audit; verified_at=null; conditions=not_disclosed.

- **Number of trials**: not_disclosed trials; verification_tier=Pending_Audit; verified_at=null; conditions=not_disclosed.

- **Task environment**: not_disclosed; verification_tier=Pending_Audit; verified_at=null; conditions=not_disclosed.

- **Mean time between interventions**: not_disclosed min; verification_tier=Pending_Audit; verified_at=null; conditions=not_disclosed.

- **Speed relative to a human**: not_disclosed ratio; verification_tier=Pending_Audit; verified_at=null; conditions=not_disclosed.

- **Source video speed multiplier**: not_disclosed x; verification_tier=Pending_Audit; verified_at=null; conditions=not_disclosed.

Comparison caveats: Do not compare peak, single-arm or unclassified payload directly with sustained bilateral payload. Only sustained bilateral payload is eligible for the default payload comparison; undisclosed values are excluded. Runtime requires the same workload and charging interval; a battery figure alone is not shift availability. Success rates require the same task, environment, autonomy level, protocol and sample-size context. A grade describes one source-backed attribute, never the entire robot. Missing evidence is not evidence of absence.
