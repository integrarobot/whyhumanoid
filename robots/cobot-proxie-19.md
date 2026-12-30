# Proxie by Cobot

[Canonical robot page](https://whyhumanoid.com/humanoids/cobot-proxie-19/) · [Method](https://whyhumanoid.com/method/)

Catalogue snapshot: 2026-12-23. Catalogue entries report what their sources say. Check the original source, date, model and test conditions. Missing values are left blank or marked as unknown.

## Before comparing

Specify Gen 1 or Gen 2: the two-arm option and the battery swap station belong to Gen 2. Payload is not published; ask for load limits per arm, gripper and cart, and what the monthly price includes.

## Specifications

- **Height (cm)**: Not disclosed
- **Weight (kg)**: Not disclosed
- **Payload or carry (kg)**: Not disclosed
- **Runtime (hours)**: Not disclosed
- **Walking speed (km/h)**: Not disclosed
- **Running speed (km/h)**: Not disclosed
- **Unveiled**: 2024-11-20 (Proxie public introduction)
- **Platform and mobility**: Wheeled mobile manipulator; Proxie uses a 360-degree swerve-drive base.
- **Degrees of freedom and grippers**: Flex Grasp gripper for cart handles, boxes and totes; Gen 2 adds an optional two-arm configuration. DoF not stated.
- **Sensors and compute**: Gen 2: ScoutSense perception at human eye level; NVIDIA Jetson on-robot compute (model not stated)
- **Battery and charging**: Gen 2: lithium iron phosphate batteries and a self-swapping battery station (maker); capacity and runtime not stated
- **Software**: Autotasking (self-identified tasks) and Vista fleet management on AWS; no WMS integration required (maker). No public SDK found on the pages reviewed.
- **Voice**: Not disclosed
- **Clothed**: Not disclosed
- **Autonomy and supervision**: Maker says Proxie identifies and completes work autonomously without human dispatchers; operators can pause, resume and confirm on the robot

## Market

- **Price and availability**: Gen 2 orderable from USD 5,000 per month (company release, 2026-06-22); configuration, term and tax basis not stated. Maker page takes fleet reservations; quote on contact.
- **B2B clients**: Not disclosed

## Company

- **Company country**: USA
- **Listing**: Private
- **Valuation**: Not disclosed in the reviewed announcement
- **Rounds**: Series B: USD 100M (2024-04-10); company-reported cumulative funding &gt;USD 140M in under two years.
- **Investors**: General Catalyst (Series B lead); Bison; Industry Ventures; Lux; Sequoia; Khosla; Mayo Clinic; Neo; 1984; MVP; Calibrate
- **Careers**: Not found

[Company profile](https://whyhumanoid.com/companies/cobot/)

- [Website](<https://www.co.bot/>)
- [LinkedIn](<https://www.linkedin.com/company/co-bot/>)

## Sources and checks

- **Initial review**: 2026-10-29
- **Latest dated source note (may cover one field)**: 2026-12-15
- **Checks recorded**: Funding checked (scope in notes); Inherited specifications not revalidated
- **Model identity**: Proxie | technical specifications pending; partial website/funding review
- 2026-11-19 | Added: LinkedIn | https://www.co.bot/
- 2026-11-23 | Platform / mobility only reviewed: Official Glide 360 drive architecture; arm configuration depends on generation. | https://www.co.bot/proxie
- 2026-12-03 | Introduction-date review | 2024-11-20 | Collaborative Robotics / PRNewswire | Proxie public introduction | https://www.prnewswire.com/news-releases/introducing-proxie-cobots-collaborative-robot-built-for-the-real-world-302311699.html | Scope: Original Proxie family. Gen 2 has a separate June 2026 unveiling.
- 2026-12-15 | Updated: Price / availability, Battery / charging, DoF / grippers, Sensors / compute, Software, Autonomy / supervision, Buyer checks | https://www.roboticstomorrow.com/news/2026/06/22/cobot-announces-second-generation-proxie-bringing-production-tested-physical-ai-to-real-operations/26756/ ; https://www.co.bot/proxie
- <https://www.prnewswire.com/news-releases/collaborative-robotics-raises-100-million-in-series-b-funding-302112670.html>
- <https://www.co.bot/>
- <https://www.co.bot/proxie>
- <https://www.prnewswire.com/news-releases/introducing-proxie-cobots-collaborative-robot-built-for-the-real-world-302311699.html>
- <https://www.roboticstomorrow.com/news/2026/06/22/cobot-announces-second-generation-proxie-bringing-production-tested-physical-ai-to-real-operations/26756/>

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
