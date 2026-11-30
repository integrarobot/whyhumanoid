# Independent technical review of the actuator wiki packet

Updated: 2026-11-30, Europe/Madrid.

Scope: technical editorial review of [articles.en.json](articles.en.json), its equations, units, source relationships and distinctions between actuator and transmission families. No production, visual, browser or performance validation is claimed here.

## Technical editorial check: pass within the reviewed scope

The final packet contains 10 articles, 17 global sources and 67 cited paragraph blocks. Final reviewed SHA-256: `b31348705ea0bd71f94ee0fc055ec993805fd17c7656b2e1d187bb7d5d7e0832`. The content author confirmed this as the stable final packet, and the hash was checked locally.

No numerical error or confusion between rotary reduction and screw translation was found. The source placements and two notation/boundary details returned to the content author have been corrected and checked. No unresolved critical technical finding remains in this packet. This pass covers conceptual editorial correctness and stated elementary calculations; it is not certification of a component or robot.

## Equations and units

| Item | Independent result | Primary support |
|---|---|---|
| Rotary power | `P = τω` gives watts for N·m and rad/s. Zero speed gives zero instantaneous mechanical output power while motor winding losses can remain. | [Northwestern transmission teaching note](https://hades.mech.northwestern.edu/index.php/Choosing_a_Motor_and_Gearing_Combination), [maxon motor reference](https://www.maxongroup.com/medias/sys_master/root/8815460712478/DC-EC-Key-Information-14-EN-42-50.pdf?attachment=true), printed pp. 42 and 44. |
| 10:1 example | 1 N·m, 1,000 rpm and 90% efficiency give 9 N·m, 100 rpm, 104.72 W input and 94.25 W output. | [Northwestern](https://hades.mech.northwestern.edu/index.php/Choosing_a_Motor_and_Gearing_Combination), power and efficiency equations. |
| Screw thrust | `F = 2πητ / lead` is dimensionally correct for torque in N·m and lead in m/rev. At 1 N·m, 0.01 m/rev and 80% forward efficiency, the result is 502.65 N, correctly rounded to 503 N. | [THK](https://tech.thk.com/en/products/pdf/en_b15_006.pdf), printed B15-7, equation (2); its N·mm/mm convention is equivalent after SI conversion. |
| Screw travel speed | `v = lead × n / 60` is correct for n in rpm and lead in m/rev. Lead and pitch are distinct concepts for multistart threads. | [THK](https://tech.thk.com/en/products/pdf/en_b15_006.pdf), feed screw lead and motion description; speed follows travel per revolution. |
| Simple planetary kinematics | `(Ns + Nr)ωc = Nsωs + Nrωr` agrees with the documented simple planetary constraint. Fixing the ring gives sun-to-carrier reduction `1 + Nr/Ns`. | [MathWorks Planetary Gear](https://www.mathworks.com/help/sdl/ref/planetarygear.html), Equations. |
| Common strain-wave example | 200 flexspline teeth versus 202 circular-spline teeth give 100:1 reduction and opposite input/output rotation when the circular spline is fixed. This is a derived example, not a product rating. | [Harmonic Drive operating principle](https://www.harmonicdrive.net/technology/harmonicdrive), two flexspline teeth of opposite movement per wave-generator revolution. |

The examples above were recalculated independently. They verify the stated elementary calculations, not a physical actuator, continuous capacity or robot payload.

## Mechanisms and performance interpretation

The packet distinguishes complete actuators from their possible mechanical transmissions. It keeps planetary gearboxes separate from planetary roller screws, ball screws separate from roller screws, and the common elliptical strain-wave arrangement separate from Triangle variants. RV-style two-stage reducers are not described as identical to a simplified single-disc cycloidal mechanism.

The descriptions were checked against [Neugart](https://www.neugart.com/en/planetary-gearbox), [Rollvis standard](https://rollvis.com/rv-planetary-roller-screws/) and [inverted](https://rollvis.com/rvi-inverted-roller-screws/) screw documentation, [Nabtesco](https://www.nabtesco.de/en/service/faq/technologies/functional-principle-of-cycloidal-gears), and [Harmonic Drive](https://www.harmonicdrive.net/technology/harmonicdrive). The current sources support the described general arrangements; they do not independently demonstrate a robot deployment or universal superiority of one family.

The treatment of zero backlash, elastic deflection, stiffness and hysteresis is consistent with the distinctions in [Harmonic Drive engineering data](https://www.harmonicdrive.net/_hd/content/documents/CSG-2UK_GearUnits.pdf), printed Engineering Data p. 20, physical PDF page 29. Peak and continuous operation are correctly separated; the maxon reference explicitly makes continuous operation dependent on thermal conditions and describes temporary overload separately.

The body contains no asserted OEM bill of materials, actuator cost split, universal actuator count, or unverified Optimus configuration. In particular, EMAG's broad actuator-count and architecture statements are not adopted as universal robot facts. Manufacturer claims remain attributed or are narrowed to their implementations.

## Findings returned to the content author

| Finding | Requested correction | Final disposition |
|---|---|---|
| Feedback and direct-drive paragraphs cite sources that do not directly explain those parts of the text. | Cite existing `maxon-control` for feedback modes and existing `modern-robotics` for direct drive. | Corrected in `actuator.operation`, first and second blocks. |
| Linear-actuator linkage paragraph cites EMAG for the perpendicular moment arm; the EMAG article does not establish that mechanics relationship. | Add [Modern Robotics 3.4, Wrenches](https://modernrobotics.northwestern.edu/nu-gm-book-resource/3-4-wrenches/), which gives `r × f` and the `mgL` moment example. Use it for the linkage explanation. | Corrected with source `modern-wrenches`, including the lead and related output explanation. |
| Triangle example rests on a video description rather than the most directly inspectable source. | Use [Harmonic Drive's official technology page](https://harmonicdrive.de/en/technology/harmonic-drive-gears) or its [Triangle brochure](https://harmonicdrive.de/fileadmin/Downloads/Produkte/Produktbroschueren/Harmonic_Drive_Triangle_Technology_EN_1064631.pdf), printed pp. 4–5. Both explicitly describe three engagement areas. | Source `harmonic-triangle` now points to the inspected official technology page and identifies the Triangle section. |
| `G` is defined as a magnitude while the torque equation does not explicitly say it uses magnitudes. | Clarify scalar magnitudes; direction requires the stated gearing arrangement. | Corrected in `gear-ratio` infobox and power explanation, including forward power flow. |
| Screw example calls 1 N·m a motor torque while the force equation needs torque at the screw input. | Say “1 N·m applied at the screw input”, or explicitly assume a direct coupling. | Corrected in `planetary-roller-screw.force`; 503 N remains correct. |

Two preliminary concerns were resolved by source inspection and require no further change: the [maxon protection article](https://support.maxongroup.com/hc/en-us/articles/4412763373970-maxon-controllers-I2t-Limitation-Motor-winding-protection), section 3, explicitly warns that current-derived torque can damage gearboxes or spindles; the Nabtesco source explicitly discusses axial/radial loads and bending moments, supporting the additional citation in rotary joint integration.

## Source-access and validation limits

The supplied CernBasher X original was not independently recovered by this reviewer. The research record distinguishes the original access failure from the mirror consulted by the content author. This review does not certify mirror equivalence, completeness or authorship; technical statements were checked against separate primary engineering sources.

For the final packet, structural checks found resolvable concept relationships and nonempty resolving citations for every summary, infobox row and paragraph block. The final input has no duplicate legacy paragraph representation. Such checks show referential integrity, not that every cited source supports every sentence. The manual technical review above supplies the narrower evidence assessment. After the initial full read, only changed technical sections and source targets were rechecked.

The review used the `robot-paper-analyzer` skill's source-first, manufacturer-attribution and capability-limit principles. It did not assign a robot maturity or verification grade because this packet is conceptual engineering explanation, not evidence of a demonstrated robot capability.
