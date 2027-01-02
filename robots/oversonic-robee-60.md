# RoBee by Oversonic

[Canonical robot page](https://whyhumanoid.com/humanoids/oversonic-robee-60/) · [Method](https://whyhumanoid.com/method/)

Catalogue snapshot: 2026-12-31. Catalogue entries report what their sources say. Check the original source, date, model and test conditions. Missing values are left blank or marked as unknown.

## Before comparing

Series R is far heavier than older RoBee data (up to 293 kg against 120 kg): check floor load. Protection is IP64 in the 2026 PDF sheet and IPX4 on the web page; confirm

## Specifications

- **Height (cm)**: 135-200 (earlier figure); 165-199 (Series R, maker)
- **Weight (kg)**: 120 (earlier figure); up to 293 (Series R, maker)
- **Payload or carry (kg)**: 3 (earlier figure, version not identified); RoBee Series R: 7.5 per arm, 15 with both arms (maker, 2026)
- **Runtime (hours)**: 8
- **Walking speed (km/h)**: 4.3 (Series R maximum speed, wheels, maker)
- **Running speed (km/h)**: Not disclosed
- **Unveiled**: 2021 (RoBee public introduction)
- **Platform and mobility**: Wheeled humanoid; RoBee industrial mobile-base configuration.
- **Degrees of freedom and grippers**: Series R: two arms, 95 cm reach, repeatability ±0.8 mm (maker); total DoF not stated on the page
- **Sensors and compute**: Series R: LiDARs and cameras for navigation, depth cameras, power/force feedback, SIL 3 obstacle detection (maker); compute not stated
- **Battery and charging**: Series R: 2 lithium-ion batteries, up to 8 h, automatic recharge, quick battery change (maker)
- **Software**: Cognitive AI; autonomous navigation; swarm/fleet operation; APIs for ERP/MES connection, cloud console (maker)
- **Voice**: Not disclosed
- **Clothed**: No
- **Autonomy and supervision**: Autonomous AMR/AGV-style navigation with obstacle avoidance; remote guidance by teach pendant or Oculus headset (maker)

## Market

- **B2B clients**: Industrial, healthcare, hazardous/strenuous tasks

## Company

- **Company country**: Italy
- **Listing**: Private
- **Valuation**: Not verified
- **Rounds**: Not verified
- **Investors**: Not verified
- **Careers**: https://www.oversonicrobotics.com/careers/

[Company profile](https://whyhumanoid.com/companies/oversonic/)

- [Website](<https://www.oversonicrobotics.com/>)
- [LinkedIn](<https://www.linkedin.com/company/oversonic-robotics-group/>)
- [YouTube](<https://www.youtube.com/@oversonicrobotics>)

## Public deployment cases

- [STMicroelectronics](https://whyhumanoid.com/deployments/oversonic-robee-st/)
- [Fondazione Santa Lucia IRCCS](https://whyhumanoid.com/deployments/robee-santalucia-001/)

## Sources and checks

- **Initial review**: 2026-10-29
- **Latest dated source note (may cover one field)**: 2026-12-15
- **Checks recorded**: Funding verification pending; Inherited specifications not revalidated
- **Model identity**: RoBee Series R (industrial), maker page and 2026 product sheet checked 2026-12-15; Series M and Series F are separate versions
- 2026-11-19 | Added: Careers | https://www.oversonicrobotics.com/
- 2026-11-23 | Platform / mobility only reviewed: Official specification lists differential and omnidirectional drive. | https://www.oversonicrobotics.com/robee-r/
- 2026-12-03 | Introduction-date review | 2021 | Province of Trento | RoBee public introduction | https://www.ufficiostampa.provincia.tn.it/content/view/pdf/199244#page=1 | Scope: Official contemporaneous December 2021 release documents already-presented robot; Wired September 2021 report corroborates same year.
- 2026-12-15 | Updated: Payload/carry (kg), Battery / charging, DoF / grippers, Sensors / compute, Software, Autonomy / supervision, Height (cm), Weight (kg), Walk (km/h), Buyer checks, Model checked | https://www.oversonicrobotics.com/robee-r/ ; https://www.oversonicrobotics.com/download/Oversonic\_Robee-R-2026-eng.pdf
- <https://www.oversonicrobotics.com/>
- <https://www.oversonicrobotics.com/robee-r/>
- <https://www.ufficiostampa.provincia.tn.it/content/view/pdf/199244#page=1>
- <https://www.oversonicrobotics.com/download/Oversonic_Robee-R-2026-eng.pdf>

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
