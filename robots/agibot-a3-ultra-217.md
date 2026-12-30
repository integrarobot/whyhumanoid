# A3 Ultra by Agibot

[Canonical robot page](https://whyhumanoid.com/humanoids/agibot-a3-ultra-217/) · [Method](https://whyhumanoid.com/method/)

Catalogue snapshot: 2026-12-23. Catalogue entries report what their sources say. Check the original source, date, model and test conditions. Missing values are left blank or marked as unknown.

## Before comparing

Distributor RBTX lists 173 cm and 56 kg, which differs from the maker docs: confirm revision. Trained operators on flat, dry, stable surfaces; emergency stop can collapse the robot (manual). 24/7 wording is not battery endurance or unattended public operation

## Specifications

- **Height (cm)**: 174
- **Weight (kg)**: 60
- **Payload or carry (kg)**: 5 per arm (maker docs)
- **Runtime (hours)**: 8 overall at 1:1 standing/walking, varies with speed and load (maker docs); 24/7 is a system-operation claim
- **Walking speed (km/h)**: 6.5 (daily maximum); under 4.3 typical
- **Running speed (km/h)**: 18.0 (top running speed)
- **Unveiled**: 2026-07-18 (A3 Ultra unveiling at WAIC 2026)
- **Platform and mobility**: Full-size bipedal humanoid for reception, guided tours, shopping assistance, inspection and research (OEM application claims)
- **Degrees of freedom and grippers**: 51 active: neck 2, arms 7 each, waist 3, legs 6 each, hands 10 each (optional, up to 20) (maker docs); product page states OmniHand up to 21
- **Sensors and compute**: 700 TOPS (product page); 2x RK3588 + NVIDIA Thor; LiDAR, chest and pelvis RGB-D, binocular and fisheye cameras, shoulder touch, GPS/RTK, UWB (maker docs)
- **Battery and charging**: 1152 Wh; direct charging, battery swap and autonomous charging; up to 2 h charge (maker docs)
- **Software**: AimMaster app for setup and operation; AimDK v3.3 with documented interfaces for motion, audio, sensors, maps, navigation and skills; OTA (maker); task policies not independently evaluated
- **Voice**: Microphones, speakers and character interaction shown in OEM material
- **Clothed**: Not established for this configuration
- **Autonomy and supervision**: OEM advertises autonomous charging and reception workflows. Manual requires trained operators, safe separation and monitoring for remote operation; no quantified independent task trial reviewed

## Market

- **Price and availability**: OEM sales enquiry; no official price, stock or delivery commitment verified. BotsDex prices are not adopted as OEM terms
- **B2B clients**: No model-specific customer deployment verified

## Company

- **Company country**: China
- **Listing**: Private
- **Valuation**: company finance not re-audited on 2026-12-01
- **Rounds**: company finance not re-audited on 2026-12-01
- **Investors**: company finance not re-audited on 2026-12-01
- **Careers**: Not found

[Company profile](https://whyhumanoid.com/companies/agibot/)

- [Website](<https://www.agibot.com/products/A3Ultra>)
- [X](<https://x.com/AgiBot_zhiyuan>)
- [LinkedIn](<https://www.linkedin.com/company/agibot/>)

## Public deployment cases

- [Mitsubishi Estate Co., Ltd.](https://whyhumanoid.com/deployments/mitsubishi-estate-tokyo-agibot-hq-cargo-poc/)

## Sources and checks

- **Initial review**: 2026-12-01
- **Latest dated source note (may cover one field)**: 2026-12-15
- **Checks recorded**: OEM identity, diagram and operating manual reviewed; manufacturer claims, not whole-robot verification. Product: application sections and Product Specifications diagram. Manual: sections 1.1, 1.2 and 2.1. Shared corporate links/classification inherited from the existing Agibot record, not re-audited.
- **Model identity**: AGIBOT A3 Ultra, checked 2026-12-01; distinct from A3; total DoF and dimensional/runtime claims from marketplaces not adopted
- 2026-12-03 | Introduction-date review | 2026-07-18 | AGIBOT | A3 Ultra unveiling at WAIC 2026 | https://www.agibot.com/news/newsroom/post-85 | Scope: Exact Ultra variant explicitly named in issuer's four-product unveiling, distinct from A3's April presentation.
- 2026-12-15 | Updated: Payload/carry (kg), Power (hours), Battery / charging, DoF / grippers, Sensors / compute, Software, Height (cm), Weight (kg), Walk (km/h), Run (km/h), Buyer checks | https://open.agibot.com/docs/en/aimdk/a3-ultra/v3\_3/dev\_guide/01-a3\_overview ; https://a.storyblok.com/f/298593/x/dca45310d1/agibot\_a3\_ultra\_technisches\_datenblatt\_rbtx\_de.pdf
- <https://www.agibot.com/products/A3Ultra>
- <https://www.agibot.com/DOCS/OS/a3/ultra-user-manual>
- <https://cms-tos.agibot.com/editorial/en/todo-20261119/db9978bf80ea0b43-a3-spec-fixed.png>
- <https://www.agibot.com/news/newsroom/post-85>
- <https://open.agibot.com/docs/en/aimdk/a3-ultra/v3_3/dev_guide/01-a3_overview>
- <https://a.storyblok.com/f/298593/x/dca45310d1/agibot_a3_ultra_technisches_datenblatt_rbtx_de.pdf>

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
