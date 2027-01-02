# Vega by Dexmate

[Canonical robot page](https://whyhumanoid.com/humanoids/dexmate-vega-22/) · [Method](https://whyhumanoid.com/method/)

Catalogue snapshot: 2026-12-31. Catalogue entries report what their sources say. Check the original source, date, model and test conditions. Missing values are left blank or marked as unknown.

## Before comparing

Confirm that the offer is for Vega 1 Pro (wheeled base) and not the bench-mounted Vega 1 U. Budget separately for end effectors, optional force/torque sensing and skill development. Runtime of 20 h has no stated duty cycle.

## Specifications

- **Height (cm)**: 171
- **Weight (kg)**: 135
- **Payload or carry (kg)**: 5 per arm (10+ lb, maker, Vega 1 Pro)
- **Runtime (hours)**: 20 (maker, Vega 1 Pro; activity not stated)
- **Walking speed (km/h)**: Not disclosed
- **Running speed (km/h)**: Not disclosed
- **Unveiled**: 2025-03-03 (Vega public introduction)
- **Platform and mobility**: Wheeled dual-arm mobile manipulator; Vega mobile configuration. Vega 1 U is a separate bench-mounted configuration.
- **Degrees of freedom and grippers**: 23 DoF (Vega 1 Pro): arms 7x2, torso 3, head 3, base 3. Optional DexGripper S or DexGripper D, or third-party tools on a published interface.
- **Sensors and compute**: Stereo RGB head camera; 2 LiDAR (front and rear) and 4 RGB cameras on the base; NVIDIA Jetson AGX Thor; arms are position-controlled, force/torque sensing is an optional add-on (Vega 1 Pro).
- **Software**: Python, C++ and Rust APIs; SDK; SimReady URDF and USD models; works with third-party models and simulators (maker).
- **Voice**: Not disclosed
- **Clothed**: No
- **Autonomy and supervision**: No autonomy is bundled: position control, safety checks and sensors work out of the box, and the buyer builds the task behaviour. VR or exoskeleton teleoperation, with human takeover (maker).

## Market

- **Price and availability**: Sold by the maker as Vega 1 Pro with an online order link; no price shown on the product page. End effectors are ordered separately (checked 2026-12-15).
- **B2B clients**: Not disclosed

## Company

- **Company country**: USA
- **Listing**: Private
- **Valuation**: Not verified
- **Rounds**: Not verified
- **Investors**: Not verified
- **Careers**: https://jobs.ashbyhq.com/dexmate

[Company profile](https://whyhumanoid.com/companies/dexmate/)

- [Website](<https://www.dexmate.ai/>)
- [X](<https://x.com/DexmateAI>)
- [LinkedIn](<https://www.linkedin.com/company/dexmate/>)
- [YouTube](<https://www.youtube.com/watch?v=PecqfiJNwQI>)

## Sources and checks

- **Initial review**: 2026-10-29
- **Latest dated source note (may cover one field)**: 2026-12-15
- **Checks recorded**: Funding verification pending; Inherited specifications not revalidated
- **Model identity**: Vega | technical specifications pending; partial website/funding review
- 2026-11-19 | Added: Careers | https://www.dexmate.ai/
- 2026-11-23 | Platform / mobility only reviewed: Official Vega product identity and mobile-base description; no specifications copied between variants. | https://www.dexmate.com/product/vega-1-pro
- 2026-12-03 | Introduction-date review | 2025-03-03 | Dexmate | Vega public introduction | https://www.youtube.com/watch?v=PecqfiJNwQI | Scope: Official Introducing Vega video, distinct from later series updates.
- 2026-12-15 | Updated: Price / availability, Payload/carry (kg), Power (hours), DoF / grippers, Sensors / compute, Software, Autonomy / supervision, Buyer checks | https://www.dexmate.ai/ ; https://www.dexmate.ai/product/vega
- <https://www.dexmate.ai/>
- <https://www.dexmate.com/product/vega-1-pro>
- <https://www.youtube.com/watch?v=PecqfiJNwQI>
- <https://www.dexmate.ai/product/vega>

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
