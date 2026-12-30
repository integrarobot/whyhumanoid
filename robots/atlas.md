# Atlas (industrial electric) by Boston Dynamics

[Canonical robot page](https://whyhumanoid.com/humanoids/boston-dynamics-atlas-industrial-electric-16/) · [Method](https://whyhumanoid.com/method/)

Catalogue snapshot: 2026-12-23. Catalogue entries report what their sources say. Check the original source, date, model and test conditions. Missing values are left blank or marked as unknown.

## Before comparing

IP67; −20 to 40 °C claimed; distinguish instantaneous/sustained loads and specification-sheet CE claim. The product page says customers will be able to integrate Atlas into Orbit (future tense): confirm which Orbit functions work today

## Specifications

- **Height (cm)**: 190
- **Weight (kg)**: 90
- **Payload or carry (kg)**: 30 sustained; 50 instantaneous; 20 one-handed
- **Runtime (hours)**: 4; 2 with heavy lifting
- **Walking speed (km/h)**: Not published in this specification sheet
- **Running speed (km/h)**: Not published in this specification sheet
- **Unveiled**: 2026-01-05 (Industrial Atlas product-version unveiling)
- **Platform and mobility**: Electric bipedal humanoid
- **Degrees of freedom and grippers**: Boston Dynamics lists 56 DoF for industrial Atlas in the product specifications checked on 23 December 2026. A separate hand design has four fingers, 13 directly actuated DoF per hand and pressure sensing on the palm and fingertips. Its effect on the published total and its use at HMGMA are unconfirmed.
- **Sensors and compute**: 360° vision; tactile sensors
- **Battery and charging**: Autonomous swap: 3 min; charging: 1.5 h
- **Software**: Orbit integration with MES/WMS; autonomous, VR and tablet modes
- **Voice**: Not disclosed
- **Clothed**: No
- **Autonomy and supervision**: Autonomous, VR teleoperation and tablet control; maker says it requires minimal supervision for a range of material handling applications (claim, no intervention rate published)

## Market

- **Price and availability**: Commercial contact; no price in specification sheet
- **B2B clients**: Announced testing customers: Hyundai Motor Group (parent company; Atlas training at its Metaplant Application Center, 2026) and GlobalFoundries (onsite testing planned from early 2027; first customer outside automotive, per Boston Dynamics 2026-11-17)

## Company

- **Company country**: USA
- **Listing**: Private
- **Valuation**: USD 1,100M (2021 transaction value; historical)
- **Rounds**: Control acquisition closed 2021-06-21. On 2026-07-16, Hyundai announced plans to buy SoftBank's remaining stake; not a VC round.
- **Investors**: Hyundai Motor Group (control); SoftBank (selling shareholder). Purchase of the remaining stake announced in 2026; closing unverified.
- **Careers**: https://bostondynamics.com/careers/

[Company profile](https://whyhumanoid.com/companies/boston-dynamics/)

- [Website](<https://bostondynamics.com/products/atlas/>)
- [X](<https://x.com/BostonDynamics>)
- [LinkedIn](<https://www.linkedin.com/company/boston-dynamics/>)
- [YouTube](<https://youtu.be/-e1_QhJ1EhQ>)

## Public deployment cases

- [Hyundai Motor Group](https://whyhumanoid.com/deployments/bd-atlas-hmgma-rmac-2026/)
- [GlobalFoundries](https://whyhumanoid.com/deployments/bd-atlas-gf-2027/)

## Sources and checks

- **Initial review**: 2026-10-29
- **Latest dated source note (may cover one field)**: 2026-12-23
- **Checks recorded**: Funding checked (scope in notes); Specifications / identity reviewed (limitations in notes)
- **Model identity**: Industrial Atlas; specification sheet dated 2025-12-23
- 2026-11-19 | Added: Careers | https://bostondynamics.com/
- 2026-12-03 | Introduction-date review | 2026-01-05 | Boston Dynamics | Industrial Atlas product-version unveiling | https://bostondynamics.com/blog/boston-dynamics-unveils-new-atlas-robot-to-revolutionize-industry/ | Scope: Product version at CES 2026, not hydraulic Atlas or the 2024 electric prototype.
- 2026-12-15 | Updated: Autonomy / supervision, Buyer checks | https://bostondynamics.com/products/atlas/
- 2026-12-23 | Updated: DoF / grippers | https://bostondynamics.com/blog/robot-hands-for-modern-ai-and-real-work/
- <https://www.hyundai.com/worldwide/en/newsroom/detail/0000001225.html>
- <https://bostondynamics.com/wp-content/uploads/2026/01/atlas-spec-sheet.pdf>
- <https://bostondynamics.com/products/atlas/>
- <https://bostondynamics.com/news/boston-dynamics-globalfoundries-expand-robotics-collaboration/>
- <https://bostondynamics.com/>
- <https://bostondynamics.com/blog/boston-dynamics-unveils-new-atlas-robot-to-revolutionize-industry/>
- <https://bostondynamics.com/blog/robot-hands-for-modern-ai-and-real-work/>

## Per-attribute verification

Standard: 1.0.0. The whole profile is not certified. Reported payload and runtime claims remain unclassified until evidence establishes the metric and conditions.

HRL: HRL_3.

- **Sustained bilateral payload**: not_disclosed kg; verification_tier=Pending_Audit; verified_at=null; conditions=not_disclosed.

- **Peak bilateral payload**: not_disclosed kg; verification_tier=Pending_Audit; verified_at=null; conditions=not_disclosed.

- **Single-arm payload**: 20 kg; verification_tier=V2_Technical_Doc; verified_at=2026-11-27; conditions=One-handed capacity; exact reach, duration and thermal protocol not disclosed.; source=<https://bostondynamics.com/wp-content/uploads/2026/01/atlas-spec-sheet.pdf>.

- **Unclassified payload claim**: not_disclosed kg; verification_tier=Pending_Audit; verified_at=null; conditions=not_disclosed.

- **Payload test conditions**: 30 kg sustained; 50 kg instantaneous; 20 kg one-handed text; verification_tier=V2_Technical_Doc; verified_at=2026-11-27; conditions=Document distinguishes load categories; bilateral configuration, repeated-duty cycle and thermal limits not disclosed.; source=<https://bostondynamics.com/wp-content/uploads/2026/01/atlas-spec-sheet.pdf>.

- **Idle or light-duty runtime**: not_disclosed h; verification_tier=Pending_Audit; verified_at=null; conditions=not_disclosed.

- **Runtime under rated load**: not_disclosed h; verification_tier=Pending_Audit; verified_at=null; conditions=not_disclosed.

- **Unclassified runtime claim**: 4 h; verification_tier=V2_Technical_Doc; verified_at=2026-11-27; conditions=General battery life; task and load unspecified. Separate heavy-lifting statement is two hours, without a load percentage.; source=<https://bostondynamics.com/wp-content/uploads/2026/01/atlas-spec-sheet.pdf>.

- **Charging time**: not_disclosed h; verification_tier=Pending_Audit; verified_at=null; conditions=not_disclosed.

- **Battery swap mechanism**: not_disclosed; verification_tier=Pending_Audit; verified_at=null; conditions=not_disclosed.

- **Battery swap time**: 3 min; verification_tier=V2_Technical_Doc; verified_at=2026-11-27; conditions=Published autonomous-change duration; station and workload test protocol not disclosed; this does not establish hot swapping.; source=<https://bostondynamics.com/wp-content/uploads/2026/01/atlas-spec-sheet.pdf>.

- **Task autonomy level**: not_disclosed; verification_tier=Pending_Audit; verified_at=null; conditions=not_disclosed.

- **Task success rate**: not_disclosed %; verification_tier=Pending_Audit; verified_at=null; conditions=not_disclosed.

- **Number of trials**: not_disclosed trials; verification_tier=Pending_Audit; verified_at=null; conditions=not_disclosed.

- **Task environment**: not_disclosed; verification_tier=Pending_Audit; verified_at=null; conditions=not_disclosed.

- **Mean time between interventions**: not_disclosed min; verification_tier=Pending_Audit; verified_at=null; conditions=not_disclosed.

- **Speed relative to a human**: not_disclosed ratio; verification_tier=Pending_Audit; verified_at=null; conditions=not_disclosed.

- **Source video speed multiplier**: not_disclosed x; verification_tier=Pending_Audit; verified_at=null; conditions=not_disclosed.

Comparison caveats: Do not compare peak, single-arm or unclassified payload directly with sustained bilateral payload. Only sustained bilateral payload is eligible for the default payload comparison; undisclosed values are excluded. Runtime requires the same workload and charging interval; a battery figure alone is not shift availability. Success rates require the same task, environment, autonomy level, protocol and sample-size context. A grade describes one source-backed attribute, never the entire robot. Missing evidence is not evidence of absence.
