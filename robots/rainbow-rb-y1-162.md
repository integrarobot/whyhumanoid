# RB-Y1 by Rainbow

[Canonical robot page](https://whyhumanoid.com/humanoids/rainbow-rb-y1-162/) · [Method](https://whyhumanoid.com/method/)

Catalogue snapshot: 2026-12-23. Catalogue entries report what their sources say. Check the original source, date, model and test conditions. Missing values are left blank or marked as unknown.

## Before comparing

Choose version: V1.2 wrist for precision, V1.3 wrist for VR teleoperation and AI training. Budget for cameras, not supplied. DoF count inconsistent across maker pages (20/24/26). Research platform, not a finished task robot (company)

## Specifications

- **Height (cm)**: 140
- **Weight (kg)**: 131 (A); 170 (M)
- **Payload or carry (kg)**: 3 per arm
- **Runtime (hours)**: Not disclosed
- **Walking speed (km/h)**: 5.4 (1.5 m/s operating speed, wheeled)
- **Running speed (km/h)**: Not applicable (wheeled)
- **Unveiled**: 2024-03 (RB-Y1 first public unveiling)
- **Platform and mobility**: Wheeled mobile dual-arm humanoid with 6-DoF leg/torso; 600×690×1,400 mm
- **Degrees of freedom and grippers**: 24 (A) / 26 (M) in the maker developer manual: arms 7×2, torso 6, head 2, wheels 2 or 4. The product page gives 20 (A) / 26 (M)
- **Sensors and compute**: Cameras not supplied, only a vision-sensor bracket; force/torque sensors built into both arms on V1.2 (maker)
- **Battery and charging**: 50 V 25 Ah (1,250 Wh, A); 50 V 50 Ah (2,500 Wh, M)
- **Software**: Open SDK; C++ / Python / ROS 2; dual-PC architecture (500 Hz real-time loop)
- **Voice**: Not disclosed
- **Clothed**: No
- **Autonomy and supervision**: Research platform; teleoperation via Leader Arm

## Market

- **Price and availability**: USD 80,000 research platform / USD 120,000 commercial platform, VAT excluded (maker pre-order price, May 2024); confirm current price
- **B2B clients**: Not disclosed

## Company

- **Company country**: South Korea
- **Listing**: KOSDAQ:277810
- **Careers**: https://rainbow-robotics.com/%ec%b1%84%ec%9a%a9/

[Company profile](https://whyhumanoid.com/companies/rainbow/)

- [Website](<https://rainbow-robotics.com/products/rb-y1/>)
- [LinkedIn](<https://www.linkedin.com/company/rainbow-robotics/>)
- [YouTube](<https://www.youtube.com/@rainbowrobotics>)

## Sources and checks

- **Initial review**: 2026-11-19
- **Latest dated source note (may cover one field)**: 2026-12-15
- **Checks recorded**: Specifications / identity reviewed (limitations in notes)
- **Model identity**: Rainbow Robotics RB-Y1 (A and M versions), rainbow-robotics.com (Korean) accessed 2026-11-19
- 2026-11-19 | Added: YouTube, Careers | https://rainbow-robotics.com/
- 2026-12-03 | Introduction-date review | 2024-03 | Rainbow Robotics | RB-Y1 first public unveiling | https://www.rainbowrobotics.com/pr/20240405-1 | Scope: Official release 5 April 2024 explicitly dates first public unveiling to the March 2024 Smart Factory + Automation World exhibition.
- 2026-12-15 | Updated: Price / availability, DoF / grippers, Sensors / compute, Buyer checks | https://rainbow-robotics.com/en/press-release-rainbow-robotics-begins-pre-orders-of-bimanual-mobile-manipulator-rb-y1-the-worlds-first-research-platform-for-ai-experts-for-80000-usd; https://rainbowrobotics.github.io/rby1-dev/hardware/overview.html; https://rainbow-robotics.com/products/rb-y1/
- <https://rainbow-robotics.com/products/rb-y1/>
- <https://rainbow-robotics.com/>
- <https://www.rainbowrobotics.com/pr/20240405-1>
- <https://rainbow-robotics.com/en/press-release-rainbow-robotics-begins-pre-orders-of-bimanual-mobile-manipulator-rb-y1-the-worlds-first-research-platform-for-ai-experts-for-80000-usd>
- <https://rainbowrobotics.github.io/rby1-dev/hardware/overview.html>

## Per-attribute verification

Standard: 1.0.0. The whole profile is not certified. Reported payload and runtime claims remain unclassified until evidence establishes the metric and conditions.

HRL: Pending audit.

- **Sustained bilateral payload**: not_disclosed kg; verification_tier=Pending_Audit; verified_at=null; conditions=not_disclosed.

- **Peak bilateral payload**: not_disclosed kg; verification_tier=Pending_Audit; verified_at=null; conditions=not_disclosed.

- **Single-arm payload**: not_disclosed kg; verification_tier=Pending_Audit; verified_at=null; conditions=not_disclosed.

- **Unclassified payload claim**: not_disclosed kg; verification_tier=Pending_Audit; verified_at=null; conditions=not_disclosed.

- **Payload test conditions**: RB-Y1 current product page: 3 kg per arm text; verification_tier=V1_OEM_Claim; verified_at=2026-11-27; conditions=Per-arm statement; model configuration, duration and reach protocol require confirmation.; source=<https://rainbow-robotics.com/en/products/rb-y1/>.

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
