# Walker Tienkung by Ubtech

[Canonical robot page](https://whyhumanoid.com/humanoids/ubtech-walker-tienkung-244/) · [Method](https://whyhumanoid.com/method/)

Catalogue snapshot: 2026-12-31. Catalogue entries report what their sources say. Check the original source, date, model and test conditions. Missing values are left blank or marked as unknown.

## Before comparing

Specify the version: the 21-DoF unit has no hands or wrist joints and half the compute of the 42-DoF unit. Confirm revision, end effectors, territory, regulatory papers and delivery. Independent performance and deployment not established.

## Specifications

- **Height (cm)**: 172
- **Weight (kg)**: ~61 (21 DoF); ~73 (42 DoF)
- **Runtime (hours)**: 3 working; 6 standing (maker)
- **Running speed (km/h)**: 10 (sprint claim, maker)
- **Unveiled**: 2025 (Walker Tienkung public launch)
- **Platform and mobility**: Bipedal humanoid, as identified by the cited product sources.
- **Degrees of freedom and grippers**: 21 (arms 4 each, no hands) or 42 (arms 7 each, 3-DoF head, two 6-DoF hands), by version (maker)
- **Sensors and compute**: 3 depth cameras, IMU, 720p camera; Core i7 + Jetson AGX Orin 275 TOPS (21 DoF) or 2x Orin 550 TOPS and 2 six-axis force sensors (42 DoF) (maker)
- **Battery and charging**: Two hot-swappable batteries, 30 Ah + 3 Ah (maker); charge time not stated
- **Software**: ROS2; SDK and URDF; whole-body motor control and sensor interfaces open (maker)
- **Autonomy and supervision**: Autonomy and required human assistance were not assessed for this configuration.

## Market

- **Price and availability**: Robots Europa (retailer) lists EUR 62,093.45, subject to availability, tax basis not stated (2026-12-15). Also listed by Funduino and Terra Robotics; confirm version, country eligibility and lead time

## Company

- **Company country**: China

[Company profile](https://whyhumanoid.com/companies/ubtech/)

## Sources and checks

- **Initial review**: 2026-12-03
- **Latest dated source note (may cover one field)**: 2026-12-15
- **Checks recorded**: Retailer-listed product identity; manufacturer confirmation pending. Technical performance not graded.
- **Model identity**: Walker Tienkung; confirmed in UBTECH brochure v1.5 (21 and 42 DoF versions), checked 2026-12-15. Equipment packages remain variants of this model.
- 2026-12-03 | Introduction-date review | 2025 | UBTECH / HKEX | Walker Tienkung public launch | https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0414/2026041401168.pdf#page=127 | Scope: Issuer Annual Report 2025 printed page 126 describes jointly launched model, distinct from original Tien Kung or 3.0.
- 2026-12-15 | Updated: Price / availability, Power (hours), Battery / charging, DoF / grippers, Sensors / compute, Software, Height (cm), Weight (kg), Run (km/h), Buyer checks, Model checked | https://www.robotseuropa.com/eu-es/UBTECH-Walker-Tienkung-Humanoid-Robot.htm ; https://a.storyblok.com/f/298593/x/b9b4f5c422/walker-tienkung-brochure-v1-5.pdf
- <https://www.robotseuropa.com/eu-es/UBTECH-Walker-Tienkung-Humanoid-Robot.htm>
- <https://www.robotseuropa.com/eu-es/UBTECH-Walker-Tienkung-Intelligence-Humanoid-Humanoid-Robot.htm>
- <https://funduino.com/products/ubtech-walker-tienkung>
- <https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0414/2026041401168.pdf#page=127>
- <https://a.storyblok.com/f/298593/x/b9b4f5c422/walker-tienkung-brochure-v1-5.pdf>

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
