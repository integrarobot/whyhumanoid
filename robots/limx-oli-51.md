# Oli by LimX

[Canonical robot page](https://whyhumanoid.com/humanoids/limx-oli-51/) · [Method](https://whyhumanoid.com/method/)

Catalogue snapshot: 2026-12-31. Catalogue entries report what their sources say. Check the original source, date, model and test conditions. Missing values are left blank or marked as unknown.

## Before comparing

Maker pages disagree on runtime (about 1.5 h in the specification, about 2 h in the FAQ). EDU is the version on offer

## Specifications

- **Height (cm)**: 165
- **Weight (kg)**: 55
- **Payload or carry (kg)**: 3 per arm (maximum, maker)
- **Runtime (hours)**: ~1.5 (maker specification page); ~2 per battery (maker FAQ)
- **Walking speed (km/h)**: 5 (maximum moving speed, maker)
- **Running speed (km/h)**: Not disclosed
- **Unveiled**: 2025-07-30 (Oli launch announcement)
- **Platform and mobility**: Full-size general-purpose humanoid; foldable seated storage for transport
- **Degrees of freedom and grippers**: 31 DoF (headline; configuration varies by version)
- **Sensors and compute**: Self-developed 6-axis IMU; head- and chest-mounted depth cameras; USB / Ethernet / power interfaces for external LiDAR or cameras; motion control on RK3588, perception on Orin NX (157 TOPS); optional backpack with AGX Orin 64 GB, 275 TOPS
- **Battery and charging**: 9,500 mAh slide-out battery; charger 58.8 V 10 A (maker)
- **Software**: Modular SDK; full Python development; open upper/lower-level APIs; URDF; Isaac Sim / MuJoCo / Gazebo; Studio no-code choreography; OTA dance library
- **Voice**: Bilingual (Chinese/English) voice conversation and voice control; custom knowledge bases
- **Clothed**: No
- **Autonomy and supervision**: Walking, mobile and stationary manipulation and teleoperation modes (maker); autonomy depends on user development, no autonomy level published

## Market

- **Price and availability**: From CNY 158,000 at launch (press, 2025-07-31). Now quoted by the maker sales team, which offers the EDU version (maker FAQ, checked 2026-12-15)
- **B2B clients**: Not disclosed

## Company

- **Company country**: China
- **Listing**: Private
- **Valuation**: Not disclosed in the reviewed announcements
- **Rounds**: Series B: USD 200M (2026-02-02). Pre-IPO: nearly USD 200M (2026-07-14). ~USD 400M over six months; not lifetime funding.
- **Investors**: Pre-IPO: IDG Capital; Lens Technology; GGG Group / Redstone VC; WestSummit; Hefei Binhu; Stone Venture; Vitalbridge; CoStone; Nanshan SEI; Shangqi; NIO Capital
- **Careers**: https://career.limxdynamics.com/index

[Company profile](https://whyhumanoid.com/companies/limx/)

- [Website](<https://www.limxdynamics.com/en>)
- [X](<https://x.com/LimX_Dynamics>)
- [LinkedIn](<https://www.linkedin.com/company/limx-dynamics/>)
- [YouTube](<https://youtu.be/sihIDeJ4Hmk>)

## Sources and checks

- **Initial review**: 2026-10-29
- **Latest dated source note (may cover one field)**: 2026-12-15
- **Checks recorded**: Funding checked (scope in notes); Inherited specifications not revalidated
- **Model identity**: Oli | technical specifications pending; partial website/funding review
- 2026-11-19 | Added: Careers | https://www.limxdynamics.com/
- 2026-11-19 | Added: Software, Platform / mobility, DoF / grippers, Sensors / compute | https://www.limxdynamics.com/en/products/oli
- 2026-11-19 | Corrected: Voice Not disclosed → Bilingual (Chinese/English) voice conversation and voice control; custom knowledge bases | https://www.limxdynamics.com/en/products/oli
- 2026-12-03 | Introduction-date review | 2025-07-30 | LimX Dynamics | Oli launch announcement | https://www.limxdynamics.com/en/news/BK000043 | Scope: Issuer explicitly dates launch 30 July 2025 and distinguishes later WRC in-person debut. Corrects inherited 2024.
- 2026-12-15 | Updated: Price / availability, Payload/carry (kg), Power (hours), Battery / charging, Sensors / compute, Walk (km/h), Autonomy / supervision, Buyer checks | https://news.qq.com/rain/a/20250731A03O7D00 ; https://www.limxdynamics.com/en/products/oli/spec ; https://www.limxdynamics.com/en/products/oli/faq
- <https://www.limxdynamics.com/en/news/BK000064>
- <https://www.limxdynamics.com/en>
- <https://www.limxdynamics.com/>
- <https://www.limxdynamics.com/en/products/oli>
- <https://www.limxdynamics.com/en/news/BK000043>
- <https://news.qq.com/rain/a/20250731A03O7D00>
- <https://www.limxdynamics.com/en/products/oli/spec>
- <https://www.limxdynamics.com/en/products/oli/faq>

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
