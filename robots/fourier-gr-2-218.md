# GR-2 by Fourier

[Canonical robot page](https://whyhumanoid.com/humanoids/fourier-gr-2-218/) · [Method](https://whyhumanoid.com/method/)

Catalogue snapshot: 2026-12-31. Catalogue entries report what their sources say. Check the original source, date, model and test conditions. Missing values are left blank or marked as unknown.

## Before comparing

Confirm hand variant, hardware/software revision and supplied compute. Approx. 3 kg is a single-hand claim, not verified sustained two-arm load. Documentation is on the OEM legacy support domain; confirm present support and availability

## Specifications

- **Height (cm)**: 175
- **Weight (kg)**: Approx. 63 (OEM net weight)
- **Payload or carry (kg)**: Approx. 3 kg per hand (OEM); sustained bilateral payload not established
- **Runtime (hours)**: Approx. 2 (OEM; workload not specified)
- **Walking speed (km/h)**: 5 (OEM)
- **Running speed (km/h)**: Not disclosed
- **Unveiled**: 2024-09 (GR-2 public unveiling)
- **Platform and mobility**: Full-size research bipedal humanoid; OEM reports experimental applications, not independently verified commercial operation
- **Degrees of freedom and grippers**: Up to 53 actuators with optional 12-DoF hands; 6 per leg, 7 per arm, 1 waist, 2 head; standard hands 6 DoF each
- **Sensors and compute**: Stereo camera, 6-axis IMU; Intel Core i7 14-core computer; optional 275 TOPS module; 6 tactile arrays on 12-DoF hands (brochure); documentation lists a 6 TOPS ARM perception module: verify supplied configuration
- **Battery and charging**: Approx. 950 Wh lithium-ion; approx. 2 h runtime and 2 h charge; 39.6 V nominal; conditions not specified
- **Software**: Ubuntu 20.04; Fourier GRX SDK; supports NVIDIA Isaac Lab, ROS and Mujoco (maker brochure); confirm interfaces for the supplied GR-2
- **Voice**: OEM describes voice-interaction module and speakers
- **Clothed**: Not established for this configuration
- **Autonomy and supervision**: Research/development platform; OEM experimental-use claims have no reviewed independent success rate, intervention rate or commercial-fleet evidence

## Market

- **Price and availability**: No current official public price, territory stock or delivery date established; confirm GR-2 configuration and support with manufacturer
- **B2B clients**: No model-specific customer deployment verified

## Company

- **Company country**: China
- **Listing**: Private
- **Valuation**: company finance not re-audited on 2026-12-01
- **Rounds**: company finance not re-audited on 2026-12-01
- **Investors**: company finance not re-audited on 2026-12-01
- **Careers**: Not found

[Company profile](https://whyhumanoid.com/companies/fourier/)

- [Website](<https://support-old.fftai.com/docs/GR-X-Humanoid-Robot/GR2/GR-2_Introduction/>)
- [X](<https://x.com/FourierRobots>)
- [LinkedIn](<https://www.linkedin.com/showcase/fourier-rehab/>)

## Sources and checks

- **Initial review**: 2026-12-01
- **Latest dated source note (may cover one field)**: 2026-12-15
- **Checks recorded**: OEM GR-2 introduction: product composition, computer performance and core parameter table. Older brochure URL now returns HTML and is not used as a live PDF specification. Launch release issued by Fourier; not independent validation. Shared corporate links/classification inherited, not re-audited.
- **Model identity**: Fourier GR-2, OEM documentation checked 2026-12-01; standard 6-DoF hands versus optional 12-DoF hands; not GR-1
- 2026-12-03 | Introduction-date review | 2024-09 | Fourier | GR-2 public unveiling | https://www.prnewswire.com/news-releases/fourier-unveils-the-next-generation-humanoid-robot-gr-2-302262068.html | Scope: Company-issued September 2024 release; month precision avoids treating international press publication day as exact first local reveal.
- 2026-12-15 | Updated: Software, Sensors / compute | https://www.fftai.com/pdf/en/gr2.pdf
- <https://support-old.fftai.com/docs/GR-X-Humanoid-Robot/GR2/GR-2_Introduction/>
- <https://www.prnewswire.com/news-releases/fourier-unveils-the-next-generation-humanoid-robot-gr-2-302262432.html>
- <https://www.prnewswire.com/news-releases/fourier-unveils-the-next-generation-humanoid-robot-gr-2-302262068.html>
- <https://www.fftai.com/pdf/en/gr2.pdf>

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
