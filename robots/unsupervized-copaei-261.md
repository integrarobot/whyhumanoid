# CoPAEI by Unsupervized

[Canonical robot page](https://whyhumanoid.com/humanoids/unsupervized-copaei-261/) · [Method](https://whyhumanoid.com/method/)

Catalogue snapshot: 2026-12-31. Catalogue entries report what their sources say. Check the original source, date, model and test conditions. Missing values are left blank or marked as unknown.

## Before comparing

Only studio renders are shown; specifications may change. CoPAEI and Open CoPAEI are separate robots. Confirm supplied hardware, measured specifications, software and cloud access. Keep prototype 0.1 and Developer Edition distinct; sample readings and workflows are not deployment evidence

## Specifications

- **Height (cm)**: 180
- **Weight (kg)**: 55 (with battery, maker)
- **Payload or carry (kg)**: 10 per arm; 20 with both arms (maker)
- **Runtime (hours)**: 2 (maker)
- **Unveiled**: Platform and Founding Cohort announced on 2026-10-02. Developer Edition pre-orders advertised on the undated home page reviewed 2026-12-14; first announcement and delivery dates unconfirmed.
- **Platform and mobility**: Modular humanoid with replaceable head, torso, arm, hip, gripper, leg and foot modules, according to the manufacturer.
- **Degrees of freedom and grippers**: 32 active DoF: head 2, arms 8×2, waist 2, legs 6×2; two-finger gripper 1 DoF (maker)
- **Sensors and compute**: 2 stereo cameras, 9-axis IMU, NVIDIA Jetson Orin Nano (maker). 20+ actuator signals advertised, such as position, velocity, motor current, torque, temperature and vibration; illustrated readings are sample data
- **Battery and charging**: 12S LiPo, 44,000 mAh; slide-out module, 2 battery sets included (maker)
- **Software**: Manufacturer describes a simulator learned from actuator recordings and claims a small sim-to-real pick-and-place example. No released simulator or downloadable dataset is established; the broader customer/cloud training workflow is advertised as the intended direction.
- **Autonomy and supervision**: Small sim-to-real pick-and-place is a manufacturer claim. Broader skill-learning/customer workflows, required supervision and independent task reliability are unconfirmed.

## Market

- **Price and availability**: Pre-order: USD 38,890 per robot or USD 999 a month; deposit USD 388.90, or USD 99 reservation for subscription; US deliveries from 2027 (maker). Founding Cohort (Oct 2026): up to ten institutions, two robots each; selection and deliveries unconfirmed

[Company profile](https://whyhumanoid.com/companies/unsupervized/)

- [Website](<https://unsupervized.com/>)

## Sources and checks

- **Initial review**: 2026-12-14
- **Latest dated source note (may cover one field)**: 2026-12-15
- **Checks recorded**: Manufacturer: prototype 0.1 and historical Founding Cohort, 2026-10-02
- **Model identity**: CoPAEI platform. The dated announcement describes 180 cm prototype 0.1. The current home page separately advertises a 180 cm Developer Edition with grippers and stereo vision; dimensions are manufacturer-stated, not independently measured.
- 2026-12-14 | Undated current manufacturer page: Developer Edition, sample readings, research claim and planned training workflow | https://unsupervized.com/
- 2026-12-14 | Historical Daily coverage, 2026-12-03; current catalogue observations remain separate | https://whyhumanoid.com/news/roundup-2026-12-03-why-humanoid-daily/07/
- 2026-12-15 | Updated: Price / availability, Payload/carry (kg), Power (hours), Battery / charging, DoF / grippers, Sensors / compute, Weight (kg), Buyer checks | https://unsupervized.com/order ; https://unsupervized.com/copaei
- <https://unsupervized.com/blog/introducing-copaei>
- <https://unsupervized.com/>
- <https://whyhumanoid.com/news/roundup-2026-12-03-why-humanoid-daily/07/>
- <https://unsupervized.com/order>
- <https://unsupervized.com/copaei>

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
