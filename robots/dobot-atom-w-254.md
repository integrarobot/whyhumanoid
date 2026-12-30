# Atom-W by Dobot

[Canonical robot page](https://whyhumanoid.com/humanoids/dobot-atom-w-254/) · [Method](https://whyhumanoid.com/method/)

Catalogue snapshot: 2026-12-23. Catalogue entries report what their sources say. Check the original source, date, model and test conditions. Missing values are left blank or marked as unknown.

## Before comparing

Needs flat floors: 3-degree slope and about 10 mm obstacles. PLC, fieldbus and functional-safety interfaces are not publicly confirmed (RBTX), so clarify them before a production cell. Hands are extra. Independent task performance is not established.

## Specifications

- **Height (cm)**: 178.5 (small chassis); 177.2 (large chassis)
- **Weight (kg)**: 136 (small chassis); 141 (large chassis), without hands
- **Payload or carry (kg)**: 3.5 rated / 5 maximum per arm, without hand or gripper (maker)
- **Runtime (hours)**: 10 approx. (maker; activity not stated)
- **Walking speed (km/h)**: 5.4 (wheeled maximum)
- **Unveiled**: 2025 (ATOM-W introduction)
- **Platform and mobility**: Wheeled humanoid with articulated upper body; small (500 x 500 mm) or large (510 x 710 mm) chassis; 3-degree slope and about 10 mm obstacle height (maker)
- **Degrees of freedom and grippers**: 22 DoF without hands in the maker total; itemised head 2, arms 7x2, waist 4 (20, as in the RBTX datasheet); optional 6-DoF hand
- **Sensors and compute**: Head depth and stereo cameras, 2 navigation LiDAR; Intel i9 and dedicated GPU (41.15 TFLOPS FP32). Wrist and waist depth cameras and hand force sensors are optional
- **Battery and charging**: 55 Ah (maker guide, 2026-08; 45 Ah in the RBTX datasheet); 2.5 h or less from 20% to 100%; manual charging or automatic docking
- **Software**: SDK, ROS 2 and URDF resources (RBTX datasheet)
- **Autonomy and supervision**: Autonomy and required human assistance were not assessed for this configuration.

## Market

- **Price and availability**: Listed by Terra Robotics. Current price, country eligibility, stock and lead time require confirmation on the exact listing.

## Company

- **Company country**: China

[Company profile](https://whyhumanoid.com/companies/dobot/)

## Sources and checks

- **Initial review**: 2026-12-03
- **Latest dated source note (may cover one field)**: 2026-12-15
- **Checks recorded**: Retailer-listed product identity; manufacturer confirmation pending. Technical performance not graded.
- **Model identity**: Atom-W (ATOM-W); confirmed by the Dobot user guide V1.0 of 2026-08-07, checked 2026-12-15. Equipment packages remain variants of this model.
- 2026-12-03 | Introduction-date review | 2025 | Dobot / HKEX | ATOM-W introduction | https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0330/2026033001520.pdf | Scope: Issuer annual report 2025 chairman statement explicitly lists ATOM-W introduced in the reporting year, not filing year 2026.
- 2026-12-15 | Updated: Payload/carry (kg), Power (hours), Battery / charging, DoF / grippers, Sensors / compute, Software, Platform / mobility, Height (cm), Weight (kg), Walk (km/h), Buyer checks, Model checked | https://a.storyblok.com/f/298593/x/c630717603/dobot-atom-w-wheeled-humanoid-robot-user-guide\_v1-0\_20260807\_en.pdf ; https://a.storyblok.com/f/298593/x/b9055ba087/rbtx\_dobot\_atom-w\_technical\_datasheet\_en.pdf
- <https://terra-robotics.de/products/dobot-atom-w-serie>
- <https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0330/2026033001520.pdf>
- <https://a.storyblok.com/f/298593/x/c630717603/dobot-atom-w-wheeled-humanoid-robot-user-guide_v1-0_20260807_en.pdf>
- <https://a.storyblok.com/f/298593/x/b9055ba087/rbtx_dobot_atom-w_technical_datasheet_en.pdf>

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
