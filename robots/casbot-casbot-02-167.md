# CASBOT 02 by CASBOT

[Canonical robot page](https://whyhumanoid.com/humanoids/casbot-casbot-02-167/) · [Method](https://whyhumanoid.com/method/)

Catalogue snapshot: 2026-12-31. Catalogue entries report what their sources say. Check the original source, date, model and test conditions. Missing values are left blank or marked as unknown.

## Before comparing

Standard lacks LiDAR, navigation, wireless charging and secondary development; EDU has them. Warranty 6 months. Modular DoF configurations: confirm delivered version

## Specifications

- **Height (cm)**: 163
- **Weight (kg)**: ~50 (~52 other configuration)
- **Payload or carry (kg)**: 1.5 per arm
- **Runtime (hours)**: ~1.5 (combined use, maker)
- **Walking speed (km/h)**: 3.6 (1 m/s step speed)
- **Running speed (km/h)**: Not disclosed
- **Unveiled**: 2025 (CASBOT 02 debut)
- **Platform and mobility**: Full-size bipedal humanoid; straight-knee walking
- **Degrees of freedom and grippers**: 25 without hands (head 2, arm 5×2, waist 1, leg 6×2); headline ≥37 with hands; dexterous hand 11 DoF (6 active)
- **Sensors and compute**: 275 TOPS compute (Orin AGX + RK3588); IMU, stereo and 2 fisheye cameras; RGB-D x1 and no LiDAR on Standard, RGB-D x3 and LiDAR on EDU (maker)
- **Battery and charging**: 48 V 10 Ah ternary lithium; one battery included, extra sold separately; wireless charging on EDU only (maker)
- **Software**: Large language model (multilingual); imitation learning + deep RL control
- **Voice**: Yes; multilingual natural-language interaction (~1.5 s response, company)
- **Clothed**: Not verified
- **Autonomy and supervision**: Control by gamepad, teleoperation or app (maker); navigation on EDU only; autonomy not quantified

## Market

- **Price and availability**: CNY 328,800 standard version at JD.com launch, 2025-06-16 (STAR Market Daily); current price not checked. Maker page links to JD.com
- **B2B clients**: Not disclosed

## Company

- **Company country**: China (Beijing)
- **Listing**: Private
- **Valuation**: Not verified
- **Rounds**: A++: several hundred million RMB (2026-10-26, China Securities Journal)
- **Investors**: A++: Zhilai Investment; Yonghua Investment; Maotian Investment; Yuanhe Chenkun; Guoke Kezhi; Luning Investment (China Securities Journal)
- **Careers**: Not found

[Company profile](https://whyhumanoid.com/companies/casbot/)

- [Website](<https://casbot.tech/product/02>)
- [LinkedIn](<https://www.linkedin.com/company/casbot/>)

## Sources and checks

- **Initial review**: 2026-11-19
- **Latest dated source note (may cover one field)**: 2026-12-15
- **Checks recorded**: Funding verification pending; Identity reviewed on official site; specifications as noted
- **Model identity**: CASBOT 02 full-size bipedal humanoid, casbot.tech/product/02 accessed 2026-11-19 (Beijing Zhongke Huiling Robotics)
- 2026-11-19 | Added: LinkedIn, Stock, Investors, Rounds | LinkedIn company page found via web search (homepage field matches official site) ; https://www.cs.com.cn/ssgs/01/2026/10/26/detail\_2026102610047252.html
- 2026-12-03 | Introduction-date review | 2025 | CASBOT | CASBOT 02 debut | https://www.linkedin.com/posts/casbot\_waic2025-casbot-humanoidrobot-activity-7354809335501262848-cAoE | Scope: Issuer says CASBOT 02 and W1 make debut at WAIC 2025; contemporaneous IT Home 28 July report corroborates. Year precision because earlier secondary June dates not verified.
- 2026-12-15 | Updated: Price / availability, Power (hours), Battery / charging, Sensors / compute, Autonomy / supervision, Buyer checks | https://www.cls.cn/detail/2061315 ; https://casbot.tech/product/02
- <https://casbot.tech/product/02>
- <https://www.cs.com.cn/ssgs/01/2026/10/26/detail_2026102610047252.html>
- <https://www.linkedin.com/posts/casbot_waic2025-casbot-humanoidrobot-activity-7354809335501262848-cAoE>
- <https://www.cls.cn/detail/2061315>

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
