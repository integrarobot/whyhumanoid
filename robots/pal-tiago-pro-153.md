# TIAGo Pro by PAL

[Canonical robot page](https://whyhumanoid.com/humanoids/pal-tiago-pro-153/) · [Method](https://whyhumanoid.com/method/)

Catalogue snapshot: 2026-12-31. Catalogue entries report what their sources say. Check the original source, date, model and test conditions. Missing values are left blank or marked as unknown.

## Before comparing

Reach: ~92-96 cm vertical, 236-240 cm horizontal depending on configuration. Borderline humanoid form

## Specifications

- **Height (cm)**: 120-155 (adjustable)
- **Weight (kg)**: 80
- **Payload or carry (kg)**: 3 per arm (excluding end-effector)
- **Runtime (hours)**: 4 (maker; activity not stated)
- **Walking speed (km/h)**: Not disclosed
- **Running speed (km/h)**: Not disclosed
- **Unveiled**: 2023-05-19 (TIAGo Pro introduction)
- **Platform and mobility**: Omnidirectional mobile manipulator: 4 mecanum wheels, lifting torso (35 cm range), pan-tilt head; PAL calls it a mobile manipulator, not a humanoid
- **Degrees of freedom and grippers**: 23 DoF including default grippers: arms 2x7; head 2 (pan/tilt); torso 1; base 4; optional Allegro Hand 16 DoF with Xela tactile fingertips
- **Sensors and compute**: RGB-D head camera, 2 laser range finders (10 m, 360-degree coverage), torque sensing on each arm actuator; Intel i5, 16 GB RAM. NVIDIA Jetson is an upgrade
- **Battery and charging**: Capacity not disclosed; additional battery and dock charging station are optional upgrades
- **Software**: ROS 2 on Ubuntu LTS with real-time kernel; MoveIt2, Nav2, ros2\_control; Docker image with PAL SDK; MuJoCo and Gazebo simulation
- **Voice**: Not disclosed
- **Clothed**: No
- **Autonomy and supervision**: Research platform; autonomy depends on integration

## Market

- **Price and availability**: Price not disclosed; quote through the maker. A single-arm version is also available.
- **B2B clients**: Not disclosed

## Company

- **Company country**: Spain
- **Listing**: Private
- **Careers**: https://pal-robotics.com/who-we-are/careers/

[Company profile](https://whyhumanoid.com/companies/pal/)

- [Website](<https://pal-robotics.com/robot/tiago-pro/>)
- [X](<https://x.com/PALRobotics?>)
- [LinkedIn](<https://www.linkedin.com/company/pal-robotics/>)

## Sources and checks

- **Initial review**: 2026-11-19
- **Latest dated source note (may cover one field)**: 2026-12-15
- **Checks recorded**: Specifications / identity reviewed (limitations in notes)
- **Model identity**: PAL TIAGo Pro, pal-robotics.com/robot/tiago-pro accessed 2026-11-19
- 2026-11-19 | Added: Careers | https://pal-robotics.com/
- 2026-11-19 | Added: Release | https://pal-robotics.com/blog/new-robot-concept-in-mobile-manipulation/
- 2026-12-03 | Introduction-date review | 2023-05-19 | PAL Robotics | TIAGo Pro introduction | https://pal-robotics.com/blog/new-robot-concept-in-mobile-manipulation/ | Scope: Issuer article explicitly dated 19 May 2023; original TIAGo dates not inherited.
- 2026-12-15 | Updated: Price / availability, Power (hours), Battery / charging, DoF / grippers, Sensors / compute, Software, Height (cm), Weight (kg) | https://pal-robotics.com/robot/tiago-pro/; https://pal-robotics.com/datasheet/tiago-pro/
- <https://pal-robotics.com/robot/tiago-pro/>
- <https://pal-robotics.com/>
- <https://pal-robotics.com/blog/new-robot-concept-in-mobile-manipulation/>
- <https://pal-robotics.com/datasheet/tiago-pro/>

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
