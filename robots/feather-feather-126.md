# Feather by Feather

[Canonical robot page](https://whyhumanoid.com/humanoids/feather-feather-126/) · [Method](https://whyhumanoid.com/method/)

Catalogue snapshot: 2026-12-31. Catalogue entries report what their sources say. Check the original source, date, model and test conditions. Missing values are left blank or marked as unknown.

## Before comparing

1.3 m/s is base speed; measure consumption with specific payload and tasks. The base price includes no end effector: standard grippers add USD 1,200 and 6-DoF hands USD 8,500

## Specifications

- **Weight (kg)**: 105 (maker, fully configured)
- **Payload or carry (kg)**: 1.8 per arm sustained, 6.8 peak, both with the arm fully extended (maker)
- **Runtime (hours)**: 10
- **Walking speed (km/h)**: 4.68 (wheeled maximum)
- **Running speed (km/h)**: Not applicable (wheels)
- **Unveiled**: 2026-09-24 (Introducing Feather original maker launch video)
- **Platform and mobility**: Wheeled; Holonomic base; lift travel 600 mm
- **Degrees of freedom and grippers**: 23 DoF: 7 per arm, 2 neck, 1 torso, 6 base; interchangeable parallel grippers or 6-DoF hands; claimed reach 1 m
- **Sensors and compute**: ZED 2i, ZED X or ZED X Mini head camera; optional wrist cameras; 4-microphone array; Jetson Nano, AGX Orin or Thor
- **Battery and charging**: Two swappable batteries; 48 V, 50 Ah; up to 10 h claimed at a 240 W load
- **Software**: Open Python / ROS 2 SDK; simulation and teleoperation
- **Autonomy and supervision**: Built-in teleoperation; autonomy depends on policies and application

## Market

- **Price and availability**: USD 32,990 Standard; USD 47,040 Performance (Orin, ZED X, 6-DoF hands); USD 16,995 bare chassis (maker configurator, read 2026-12-15). USD 29,990 promotional price recorded earlier; website claims shipping

## Company

- **Company country**: USA
- **Valuation**: Not verified
- **Rounds**: Not verified
- **Investors**: Not verified
- **Careers**: https://feather.dev/careers

[Company profile](https://whyhumanoid.com/companies/feather/)

- [Website](<https://feather.dev/>)
- [X](<https://x.com/featherrobotics>)
- [LinkedIn](<https://www.linkedin.com/company/feather-robotics/>)

## Sources and checks

- **Initial review**: 2026-10-29
- **Latest dated source note (may cover one field)**: 2026-12-15
- **Checks recorded**: Funding verification pending; Specifications / identity reviewed (limitations in notes)
- **Model identity**: Feather; wheeled bimanual platform
- 2026-11-19 | Added: Careers | https://feather.dev/
- 2026-12-03 | Introduction-date review pending | No substantiated presentation year established for this exact model/version in the sources reviewed. Do not inherit the year of an earlier model, company founding, review or product-page update. | Reviewed manufacturer route: https://feather.dev/
- 2026-12-03 | Pending-introduction follow-up | Date remains unverified. The dated report announces funding and says a bigger product launch is still ahead. It does not establish the first public presentation year of this exact robot; no year assigned from the financing date. | Reviewed source: https://techcrunch.com/2026/09/24/meet-feather-the-startup-building-the-android-of-robotics-for-developers/
- 2026-12-03 | Remaining-34 introduction-date review | 2026-09-24 | Feather Robotics | Introducing Feather original maker launch video | https://www.youtube.com/watch?v=3TeEwk3wK8w | Scope: Original YouTube player metadata confirms title Introducing Feather, maker channel @Feather\_Robotics, www.feather.dev description, and publish/upload 2026-09-24. This replaces the previously rejected financing-only evidence with a dated primary robot presentation.
- 2026-12-15 | Updated: Country, Weight (kg), Payload/carry (kg), DoF / grippers, Sensors / compute, Battery / charging, Price / availability, Buyer checks | https://feather.dev/ ; https://feather.dev/technology ; https://feather.dev/build
- <https://feather.dev/>
- <https://techcrunch.com/2026/09/24/meet-feather-the-startup-building-the-android-of-robotics-for-developers/>
- <https://www.youtube.com/watch?v=3TeEwk3wK8w>
- <https://feather.dev/technology>
- <https://feather.dev/build>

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
