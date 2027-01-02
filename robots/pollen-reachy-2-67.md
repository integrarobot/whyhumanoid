# Reachy 2 by Pollen

[Canonical robot page](https://whyhumanoid.com/humanoids/pollen-reachy-2-67/) · [Method](https://whyhumanoid.com/method/)

Catalogue snapshot: 2026-12-31. Catalogue entries report what their sources say. Check the original source, date, model and test conditions. Missing values are left blank or marked as unknown.

## Before comparing

Distinguish the base's 80 kg payload from 3 kg per arm. Budget for a separate AI computer: the onboard one is CPU only. Confirm price, lead time and whether the mobile base is included.

## Specifications

- **Height (cm)**: 136–166 (adjustable height)
- **Weight (kg)**: Up to 50 (complete system)
- **Payload or carry (kg)**: 3 per arm
- **Runtime (hours)**: 8 (mobile base, maker); about 10 (The Batch, 2025)
- **Walking speed (km/h)**: Not disclosed
- **Running speed (km/h)**: Not disclosed
- **Unveiled**: 2024 (Reachy 2 public product documentation)
- **Platform and mobility**: Mobile manipulator with omnidirectional base; no legs
- **Degrees of freedom and grippers**: 7 DoF per arm; Orbita 2D/3D actuators
- **Sensors and compute**: Stereo vision + RGB-D; base LiDAR. Onboard SolidRun Bedrock V3000 CPU computer, no GPU: AI processing runs on the customer's own computer (maker)
- **Battery and charging**: Mobile base: 8 h battery life (maker). The Batch (2025) reports a rechargeable 24 V battery with around 10 h. Charge time not stated
- **Software**: ROS 2 Humble; Python SDK; open hardware/software
- **Voice**: Not disclosed
- **Clothed**: No
- **Autonomy and supervision**: VR teleoperation or Python control; autonomy depends on the developed system

## Market

- **Price and availability**: On sale at USD 70,000 (Decrypt, 2025-04); configuration and tax basis not stated. The current maker page shows no price: request a quote.
- **B2B clients**: Research, education, teleoperation, manipulation prototyping

## Company

- **Company country**: France
- **Listing**: Acquired by Hugging Face (2025)
- **Valuation**: Acquisition price not disclosed
- **Rounds**: Acquisition announced 2025-04-14
- **Investors**: Hugging Face (acquirer, 2025)
- **Careers**: Not found

[Company profile](https://whyhumanoid.com/companies/pollen/)

- [Website](<https://pollen-robotics.com/reachy-2/>)
- [X](<https://x.com/pollenrobotics>)
- [LinkedIn](<https://www.linkedin.com/company/pollen-robotics/>)
- [YouTube](<https://www.youtube.com/watch?v=T3RdwDkZA9c>)

## Sources and checks

- **Initial review**: 2026-10-29
- **Latest dated source note (may cover one field)**: 2026-12-15
- **Checks recorded**: Funding checked (scope in notes); Specifications / identity reviewed (limitations in notes)
- **Model identity**: Reachy 2; bimanual platform with optional base
- 2026-12-03 | Introduction-date review | 2024 | Pollen Robotics | Reachy 2 public product documentation | https://www.pollen-robotics.com/wp-content/uploads/2024/10/Reachy2-Single-Arm-with-mobile-base-Datasheet.pdf#page=6 | Scope: Manufacturer 2024 datasheet; original Reachy distinct 2020 platform. Year only, not PDF upload month as launch day.
- 2026-12-15 | Updated: Price / availability, Power (hours), Battery / charging, Sensors / compute, Buyer checks | https://decrypt.co/315184/the-worlds-first-factory-ready-open-source-humanoid-robot ; https://docs.pollen-robotics.com/hardware-guide/specifications/mobile-base/ ; https://www.deeplearning.ai/the-batch/hugging-face-acquires-pollen-robotics-launches-reachy-2-robot-for-open-source-research ; https://docs.pollen-robotics.com/hardware-guide/specifications/general/
- <https://huggingface.co/blog/hugging-face-pollen-robotics-acquisition>
- <https://pollen-robotics.com/reachy-2/>
- <https://pollen-robotics.com/>
- <https://www.pollen-robotics.com/wp-content/uploads/2024/10/Reachy2-Single-Arm-with-mobile-base-Datasheet.pdf#page=6>
- <https://decrypt.co/315184/the-worlds-first-factory-ready-open-source-humanoid-robot>
- <https://docs.pollen-robotics.com/hardware-guide/specifications/mobile-base/>
- <https://www.deeplearning.ai/the-batch/hugging-face-acquires-pollen-robotics-launches-reachy-2-robot-for-open-source-research>
- <https://docs.pollen-robotics.com/hardware-guide/specifications/general/>

## Per-attribute verification

Standard: 1.0.0. The whole profile is not certified. Reported payload and runtime claims remain unclassified until evidence establishes the metric and conditions.

HRL: Pending audit.

- **Sustained bilateral payload**: not_disclosed kg; verification_tier=Pending_Audit; verified_at=null; conditions=not_disclosed.

- **Peak bilateral payload**: not_disclosed kg; verification_tier=Pending_Audit; verified_at=null; conditions=not_disclosed.

- **Single-arm payload**: not_disclosed kg; verification_tier=Pending_Audit; verified_at=null; conditions=not_disclosed.

- **Unclassified payload claim**: not_disclosed kg; verification_tier=Pending_Audit; verified_at=null; conditions=not_disclosed.

- **Payload test conditions**: Reachy 2: approximately 3 kg payload per arm text; verification_tier=V1_OEM_Claim; verified_at=2026-11-27; conditions=Per-arm lift statement; no rated duration, reach or thermal protocol.; source=<https://pollen-robotics.com/reachy-2/>.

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
