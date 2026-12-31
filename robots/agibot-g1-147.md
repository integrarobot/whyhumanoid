# G1 by Agibot

[Canonical robot page](https://whyhumanoid.com/humanoids/agibot-g1-147/) · [Method](https://whyhumanoid.com/method/)

Catalogue snapshot: 2026-12-31. Catalogue entries report what their sources say. Check the original source, date, model and test conditions. Missing values are left blank or marked as unknown.

## Before comparing

DoF discrepancy on the page (20 vs 26). Obstacle mounting up to 20 mm. Not a bipedal humanoid

## Specifications

- **Height (cm)**: 130-180 (adjustable)
- **Weight (kg)**: 150
- **Payload or carry (kg)**: 3 continuous with one arm
- **Runtime (hours)**: 4+
- **Walking speed (km/h)**: Not disclosed
- **Running speed (km/h)**: Not disclosed
- **Unveiled**: 2023-11 (Original Genie G1 presentation, stated in manufacturer launch coverage for its successor)
- **Platform and mobility**: Wheeled dual-arm robot with lifting/bending waist; in-place turning chassis; no legs
- **Degrees of freedom and grippers**: 20 excluding end-effector (spec table); page text also says 26 DoF; 6-DoF end-effector or two-finger gripper
- **Sensors and compute**: 3 RGB-D + 5 fisheye cameras; six-axis force sensors on both arms; chassis RGB-D and LiDAR; Jetson AGX Orin 64 GB
- **Battery and charging**: Not disclosed; runtime 4 h+
- **Software**: VR / motion-capture teleoperation; end-cloud data collection; HMI for O&amp;M; OTA
- **Voice**: Not disclosed
- **Clothed**: No
- **Autonomy and supervision**: Teleoperated data collection and model inference; emergency stop and collision protection

## Market

- **Price and availability**: Price not disclosed (contact sales); maker page claims large-scale production with immediate delivery (checked 2026-12-15)
- **B2B clients**: Not disclosed

## Company

- **Company country**: China
- **Listing**: Private
- **Careers**: Not found

[Company profile](https://whyhumanoid.com/companies/agibot/)

- [Website](<https://www.agibot.com/products/G1>)
- [X](<https://x.com/AgiBot_zhiyuan>)
- [LinkedIn](<https://www.linkedin.com/company/agibot/>)
- [YouTube](<https://www.youtube.com/channel/UCuKcqTxz_fe1PbrsIAQXr5A>)

## Sources and checks

- **Initial review**: 2026-11-19
- **Latest dated source note (may cover one field)**: 2026-12-15
- **Checks recorded**: Specifications / identity reviewed (limitations in notes)
- **Model identity**: AGIBOT G1 general-purpose robot for data collection and model inference, agibot.com/products/G1 accessed 2026-11-19; G1 Max listed separately
- 2026-11-19 | Added: YouTube | https://www.agibot.com/
- 2026-12-03 | Introduction-date review pending | No substantiated presentation year established for this exact model/version in the sources reviewed. Do not inherit the year of an earlier model, company founding, review or product-page update. | Reviewed manufacturer route: https://www.agibot.com/products/G1
- 2026-12-03 | Pending-introduction follow-up | 2023-11 | Securities Times, contemporaneous AGIBOT G2 launch reporting | Original Genie G1 presentation, stated in manufacturer launch coverage for its successor | https://www.stcn.com/article/detail/3384386.html | Scope: 16 October 2025 report explicitly dates predecessor Genie G1 to November 2023. Applies to G1 model, not G1 Max, later commercial store opening in August 2025, or the distinct G1–G5 intelligence-level roadmap.
- 2026-12-15 | Updated: Price / availability | https://www.agibot.com/products/G1
- <https://www.agibot.com/products/G1>
- <https://www.agibot.com/>
- <https://www.stcn.com/article/detail/3384386.html>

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
