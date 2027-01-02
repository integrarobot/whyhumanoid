# Mabel by Mabel

[Canonical robot page](https://whyhumanoid.com/humanoids/mabel-mabel-133/) · [Method](https://whyhumanoid.com/method/)

Catalogue snapshot: 2026-12-31. Catalogue entries report what their sources say. Check the original source, date, model and test conditions. Missing values are left blank or marked as unknown.

## Before comparing

Research open-source build; fingertip reach floor to 2.23 m; parts cost excludes labor and integration

## Specifications

- **Height (cm)**: 116-180 (lift range, paper)
- **Weight (kg)**: 61.8 (paper)
- **Payload or carry (kg)**: ~3.5 (model load limit, paper; not a measured payload)
- **Runtime (hours)**: 4 with the 24 V pack; about 2 with power-tool batteries (paper)
- **Unveiled**: 2026 (MABEL public research platform introduction)
- **Platform and mobility**: Wheeled; Anthropomorphic mobile bimanual robot: two 7-DOF arms, pitching torso, 0.635 m lift, 3-DOF head, holonomic base
- **Degrees of freedom and grippers**: 56 functional DOF (59 motors): 2×17-DOF ORCA hands, 2×7-DOF arms, 3-DOF head, 1-DOF torso pitch, lift
- **Sensors and compute**: ZED Mini on the head and Intel RealSense D405 on each wrist in the experiments; runs on MacBook Pro M1, Raspberry Pi 5, Jetson Orin or Jetson Thor; head view streamed to Vision Pro
- **Battery and charging**: 24 V pack, about 4 h; or swappable 40 V power-tool batteries, about 2 h (paper)
- **Software**: Open-source stack: teleoperation, control, simulation and learning pipeline; Apple Vision Pro whole-body teleoperation
- **Autonomy and supervision**: Teleoperated demonstration collection and policy training (AI harness); not a turnkey autonomous product

## Market

- **Price and availability**: Open hardware/DIY: essential build parts subtotal USD 8,056; buy-built version waitlist

[Company profile](https://whyhumanoid.com/companies/mabel/)

- [Website](<https://robotmabel.github.io/website/index.html>)

## Sources and checks

- **Initial review**: 2026-11-19
- **Latest dated source note (may cover one field)**: 2026-12-15
- **Checks recorded**: https://robotmabel.github.io/website/index.html
- **Model identity**: MABEL v1.0 open-source mobile bimanual robot (robotmabel.github.io)
- 2026-12-03 | Introduction-date review | 2026 | MABEL authors | MABEL public research platform introduction | https://arxiv.org/abs/2611.04083 | Scope: 2026 primary paper, distinct from older Michigan MABEL; year precision because IROS proceedings may precede November preprint.
- 2026-12-15 | Updated: Height (cm), Weight (kg), Payload/carry (kg), Battery / charging, Power (hours), Sensors / compute | https://arxiv.org/html/2611.04083v1
- <https://robotmabel.github.io/website/index.html>
- <https://arxiv.org/abs/2611.04083>
- <https://arxiv.org/html/2611.04083v1>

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
