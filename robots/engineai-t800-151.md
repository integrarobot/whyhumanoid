# T800 by Engineai

[Canonical robot page](https://whyhumanoid.com/humanoids/engineai-t800-151/) · [Method](https://whyhumanoid.com/method/)

Catalogue snapshot: 2026-12-23. Catalogue entries report what their sources say. Check the original source, date, model and test conditions. Missing values are left blank or marked as unknown.

## Before comparing

450 N·m is peak joint torque. Specify edition: Basic has no LiDAR, hands or secondary development. Maker pages showed no price in October 2026; a USD 40,500-80,800 list was withdrawn in September (There's A Robot For That)

## Specifications

- **Height (cm)**: 173
- **Weight (kg)**: 75-85 (varies by configuration)
- **Payload or carry (kg)**: 5 per dexterous hand (Pro/Max)
- **Runtime (hours)**: 3-5
- **Walking speed (km/h)**: Not disclosed
- **Running speed (km/h)**: ≥7.2 (≥2 m/s, hardware supported)
- **Unveiled**: 2025-12 (T800 unveiling)
- **Platform and mobility**: Full-size bipedal humanoid; aviation aluminium + titanium; active leg-joint cooling
- **Degrees of freedom and grippers**: 25 (Basic); 29 + 14 hand = 43 (Pro); 32 + 14 = 46 (Max); 7-DoF hands with tactile sensing
- **Sensors and compute**: Wide-FOV binocular head camera; 3D LiDAR (not on Basic); 8-core CPU
- **Battery and charging**: Modular solid-state lithium battery, quick-release; up to 4 h claimed in marketing, 3-5 h in spec table
- **Software**: Orin NX 16G (Basic) / AGX Orin 64G, upgradable to Thor (Open Source, Pro, Max); secondary development except Basic
- **Voice**: Microphone and speaker
- **Clothed**: No
- **Autonomy and supervision**: Martial-arts demos; autonomy level not quantified

## Market

- **Price and availability**: Basic from CNY 180,000; other three editions by quote (Shenzhen Daily, 2025-12-05). Confirm the current quote
- **B2B clients**: Not disclosed

## Company

- **Company country**: China
- **Listing**: Private
- **Careers**: https://www.engineai.com.cn/career.html

[Company profile](https://whyhumanoid.com/companies/engineai/)

- [Website](<https://en.engineai.com.cn/product-t800>)
- [X](<https://x.com/engineairobot>)
- [LinkedIn](<https://www.linkedin.com/company/engineai-robotics/>)

## Public deployment cases

- [Luxshare](https://whyhumanoid.com/deployments/engineai-luxshare-suzhou-reported/)
- [Luxshare Precision](https://whyhumanoid.com/deployments/engineai-t800-luxshare-suzhou/)

## Sources and checks

- **Initial review**: 2026-11-19
- **Latest dated source note (may cover one field)**: 2026-12-15
- **Checks recorded**: Specifications / identity reviewed (limitations in notes)
- **Model identity**: EngineAI T800 Basic / Open Source / Pro / Max editions, en.engineai.com.cn/product-t800 accessed 2026-11-19
- 2026-11-19 | Added: Careers, LinkedIn | https://en.engineai.com.cn/; LinkedIn company page found via web search (slug and company description match official site)
- 2026-11-19 | Added: Release | https://en.engineai.com.cn/about-news-media/37.html
- 2026-12-03 | Introduction-date review | 2025-12 | EngineAI | T800 unveiling | https://en.engineai.com.cn/about-news/37.html | Scope: Issuer launch account published 8 December 2025; month precision, not later CES 2026 attendance.
- 2026-12-15 | Updated: Price / availability, Buyer checks | https://drc.sz.gov.cn/ywb/szxw/ztbd/content/post\_12533344.html; https://theresarobotforthat.com/blog/engineai-t800-price/
- <https://en.engineai.com.cn/product-t800>
- <https://en.engineai.com.cn/>
- <https://en.engineai.com.cn/about-news-media/37.html>
- <https://en.engineai.com.cn/about-news/37.html>
- <https://drc.sz.gov.cn/ywb/szxw/ztbd/content/post_12533344.html>
- <https://theresarobotforthat.com/blog/engineai-t800-price/>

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
