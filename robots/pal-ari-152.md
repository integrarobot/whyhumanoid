# ARI by PAL

[Canonical robot page](https://whyhumanoid.com/humanoids/pal-ari-152/) · [Method](https://whyhumanoid.com/method/)

Catalogue snapshot: 2026-12-31. Catalogue entries report what their sources say. Check the original source, date, model and test conditions. Missing values are left blank or marked as unknown.

## Before comparing

Social/research robot, not for manipulation-heavy tasks. LiDAR navigation is a separate pack the maker recommends for complex environments. The datasheet cites ROS Noetic, a ROS 1 release: ask about ROS 2 support.

## Specifications

- **Height (cm)**: 165
- **Weight (kg)**: Not verified
- **Payload or carry (kg)**: Not disclosed
- **Runtime (hours)**: 8-12
- **Walking speed (km/h)**: Not disclosed
- **Running speed (km/h)**: Not disclosed
- **Unveiled**: 2019 (ARI unveiling)
- **Platform and mobility**: Wheeled social humanoid (165 × 53 × 73 cm); no legs
- **Degrees of freedom and grippers**: Head 2, arms 5 each, mobile base 2 (datasheet)
- **Sensors and compute**: 8 MP RGB head camera (RGB-D optional), front RealSense D435i RGB-D, 4 digital microphones; LiDAR YDLIDAR TG15, thermal camera and NVIDIA Orin GPU are optional; Intel i5/i7/i9
- **Battery and charging**: 24 V, 40 Ah battery (60 Ah optional); autonomy 8-12 h. The datasheet prints the unit as VAh.
- **Software**: ROS Noetic on real-time Linux; custom behaviours; HRI research platform; face processing, skeleton tracking
- **Voice**: Yes; social interaction
- **Clothed**: No
- **Autonomy and supervision**: Information, promotional campaigns and HRI research (company)

## Market

- **Price and availability**: Price not disclosed
- **B2B clients**: Not disclosed

## Company

- **Company country**: Spain
- **Listing**: Private
- **Careers**: https://pal-robotics.com/who-we-are/careers/

[Company profile](https://whyhumanoid.com/companies/pal/)

- [Website](<https://pal-robotics.com/robot/ari/>)
- [X](<https://x.com/PALRobotics?>)
- [LinkedIn](<https://www.linkedin.com/company/pal-robotics/>)

## Sources and checks

- **Initial review**: 2026-11-19
- **Latest dated source note (may cover one field)**: 2026-12-15
- **Checks recorded**: Specifications / identity reviewed (limitations in notes)
- **Model identity**: PAL ARI social and collaborative robot, pal-robotics.com/robot/ari accessed 2026-11-19
- 2026-11-19 | Added: Careers | https://pal-robotics.com/
- 2026-11-19 | Added: Release | https://pal-robotics.com/timeline/
- 2026-12-03 | Introduction-date review | 2019 | PAL Robotics | ARI unveiling | https://pal-robotics.com/blog/creation-customisable-social-robot-ari/ | Scope: Manufacturer explicitly states introduction in 2019.
- 2026-12-15 | Updated: DoF / grippers, Battery / charging, Sensors / compute, Software, Buyer checks | https://pal-robotics.com/datasheet/ari/
- <https://pal-robotics.com/robot/ari/>
- <https://pal-robotics.com/>
- <https://pal-robotics.com/timeline/>
- <https://pal-robotics.com/blog/creation-customisable-social-robot-ari/>
- <https://pal-robotics.com/datasheet/ari/>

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
