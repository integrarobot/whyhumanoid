# Igris by Robros

[Canonical robot page](https://whyhumanoid.com/humanoids/robros-igris-79/) · [Method](https://whyhumanoid.com/method/)

Catalogue snapshot: 2026-12-31. Catalogue entries report what their sources say. Check the original source, date, model and test conditions. Missing values are left blank or marked as unknown.

## Before comparing

Match robot and SDK versions: robots on v2.1.3 return positive error codes, so code written for SDK v2.1.1 can miss failures (maker developer site)

## Specifications

- **Height (cm)**: 154
- **Weight (kg)**: 56
- **Payload or carry (kg)**: Not disclosed
- **Runtime (hours)**: Not disclosed
- **Walking speed (km/h)**: Not disclosed
- **Running speed (km/h)**: Not disclosed
- **Unveiled**: 2025-02 (IGRIS public unveiling)
- **Platform and mobility**: Legged humanoid for indoor collaboration; slopes and stairs claimed (IGRIS-C, maker)
- **Degrees of freedom and grippers**: IGRIS-C: arms 7 each, hands 6 each, neck 2, waist 3, legs 6 each (maker)
- **Sensors and compute**: RGB stereo and depth camera, 6-axis IMU, encoders (IGRIS-C, maker); compute not stated
- **Battery and charging**: 17,000 mAh, 48 V; direct charge, 2.5 h (IGRIS-C, maker); runtime not published
- **Software**: Linux, Cyclone DDS, C++ and Python APIs; reinforcement and imitation learning (IGRIS-C, maker)
- **Voice**: Not disclosed
- **Clothed**: No
- **Autonomy and supervision**: Supplied with a Master Arm for teleoperation; autonomy level not published (IGRIS-C, maker)

## Market

- **Price and availability**: Available in South Korea, global inquiries welcomed; no price published (maker, checked 2026-12-15)
- **B2B clients**: Not disclosed

## Company

- **Company country**: South Korea
- **Listing**: Private
- **Valuation**: Not verified
- **Rounds**: Not verified
- **Investors**: Not verified
- **Careers**: Not found

[Company profile](https://whyhumanoid.com/companies/robros/)

- [Website](<https://robros.co.kr/>)
- [LinkedIn](<https://www.linkedin.com/company/robros/>)
- [YouTube](<https://www.youtube.com/watch?v=RQBLrPunlHc>)

## Public deployment cases

- [Nepes](https://whyhumanoid.com/deployments/robros-nepes-sandbox-2026/)
- [Sungwoo Hitech](https://whyhumanoid.com/deployments/robros-sungwoo-hitech-sandbox-2026/)
- [HD Hyundai Samho](https://whyhumanoid.com/deployments/robros-hd-hyundai-samho-sandbox-2026/)
- [Delivery Lab](https://whyhumanoid.com/deployments/robros-delivery-lab-sandbox-2026/)
- [Lotte Global Logistics](https://whyhumanoid.com/deployments/robros-lotte-global-logistics-2026/)

## Sources and checks

- **Initial review**: 2026-10-29
- **Latest dated source note (may cover one field)**: 2026-12-15
- **Checks recorded**: Funding verification pending; Inherited specifications not revalidated
- **Model identity**: IGRIS-C, robros.co.kr product page checked 2026-12-15 (154 cm, 56 kg)
- 2026-12-03 | Introduction-date review | 2025-02 | ROBROS | IGRIS public unveiling | https://www.robros.co.kr/en/news/62a18152-3813-47f5-a346-daccfb95c739 | Scope: Issuer release 19 February 2025 dates its unveiling to Korea Robot Conference, 12–15 February. No inference of IGRIS-C date.
- 2026-12-15 | Updated: Price / availability, Battery / charging, DoF / grippers, Sensors / compute, Software, Platform / mobility, Autonomy / supervision, Buyer checks, Model checked | https://www.robros.co.kr/en/igrisc ; https://www.robros.co.kr/en/developers
- <https://robros.co.kr/>
- <https://www.robros.co.kr/en/news/62a18152-3813-47f5-a346-daccfb95c739>
- <https://www.robros.co.kr/en/igrisc>
- <https://www.robros.co.kr/en/developers>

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
