# ASUMO Fuencarral: inspection pilot review, publication held

The master now contains one non-humanoid ASUMO case at Fuencarral, Madrid, with stage `pilot`. ANYbotics names the platform as ANYmal but does not establish a variant. The case stays `internal` while publication and D1 are deferred.

## Identity, roles and deduplication

- Case: `OR-C-ASUMO-FUENCARRAL-ANYMAL`, Other Robots → Cases; native row 28.
- Platform: ANYbotics ANYmal, variant unknown. `model_ids: []` is intentional. No C, D or X record, specifications or model hyperlink is assigned.
- Existing family: `legged-inspection`. Existing supplier: `OR-P-ANYBOTICS`; [existing company](https://whyhumanoid.com/companies/anybotics/). No company, provider, software or model row is added.
- Task and sector: substation inspection (`inspect`, `energy_utilities`). No humanoid count or humanoid coexistence claim.
- Reported date: 2024-09-20, the selected GMV robot-integration account. The earlier project-pilot source is dated 2023-09-14; the manufacturer account is dated 2024-12-04. None is substituted for a commissioning date.

| Participant | Supported role |
|---|---|
| Elewit | Joint project promoter and innovation platform |
| Red Eléctrica | Joint project promoter and substation operator |
| GMV | Integration of uPathWay with the quadruped |
| ANYbotics | Platform manufacturer and supplier; names ANYmal |

The private proposal and fresh master checks were reconciled by GMV, Elewit/Red Eléctrica, ASUMO, Fuencarral and ANYmal; no equivalent case was found in the checked master, Other Robots/Deployments, Integrators or PRs. Existing ANYbotics, model and family identities were reused where supported. This is separate from IVI/Robotnik, RTE Campus Transfo, Whitegate and other ANYmal pilots. The 26 prior native cases, including the separately held Arvato Louisville case, are preserved.

## Case text

Elewit and Red Eléctrica described ASUMO as an R&D pilot at the Fuencarral substation in Madrid in September 2023. GMV's September 2024 account describes integrating its uPathWay software with an ANYbotics quadruped for substation inspection. ANYbotics identifies the platform as ANYmal in its December 2024 account, without establishing a particular variant. GMV reports analogue-indicator reading, thermographic reporting and oil-leak detection as task functions; these remain participant-reported capabilities, not independently measured results.

Pilot documented by Elewit/Red Eléctrica in 2023. Later GMV and ANYbotics accounts do not independently establish routine or current operation. ANYmal generation is not identified; no C, D or X specification is attributed to this case. Continuity, human-intervention requirements and frequency, exact commissioning, robot count, commercial terms and independently verified performance remain unknown. Reported inspection functions are not measured productivity, savings or safety outcomes. Source publication dates are not commissioning dates. No humanoid coexistence is reported.

The pilot classification is retained from the joint project-promoter/operator source. Later participant accounts do not independently establish current routine operation. `control_mode` remains unknown: autonomous functions described by participants do not establish the case's human-intervention requirements or frequency. No throughput, improvement, savings, safety, exact commissioning, robot count, commercial term or current availability claim is added.

## Sources and exact evidence scope

- [Elewit: Elewit y Red Eléctrica desarrollan un proyecto para optimizar la gestión en remoto de subestaciones a través de IA, IoT y analítica de datos](https://www.elewit.ventures/es/actualidad/elewit-red-electrica-desarrollan-un-proyecto-para-optimizar-gestion-en-remoto-subestaciones-a-traves-de-ia-iot-analitica-de-datos) (2023-09-14; checked 2026-12-15). Locator: Piloto de innovación tecnológica; opening project description and Fuencarral development-status paragraph. ASUMO as a joint Elewit/Red Eléctrica R&D pilot at Fuencarral, Madrid. Does not establish an exact commissioning date, a particular robot version, routine operation in 2026 or measured robot performance.
- [GMV: GMV presenta en ANYbotics Industry Forum el proyecto ASUMO de robótica móvil autónoma para la inspección de subestaciones eléctricas](https://www.gmv.com/es/comunicacion/noticias/gmv-presenta-anybotics-industry-forum-proyecto-asumo-robotica-movil-autonoma) (2024-09-20; checked 2026-12-15). Locator: Integration paragraph beginning La intervención de GMV; inspection-task paragraphs. GMV's reported integration of uPathWay with an ANYbotics quadruped for Fuencarral; source-attributed inspection functions. Does not establish independent replication, a specified ANYmal variant, current continuity or a quantified improvement.
- [ANYbotics: ANYmal Robots Transform Power Industry with GMV and Elewit Collaboration](https://www.anybotics.com/news/anymal-robots-transform-power-industry-with-gmv-and-elewit-collaboration/) (2024-12-04; checked 2026-12-15). Locator: uPathWay-ANYmal Solution Shows its Mettle at Elewit; Fuencarral interface caption. Manufacturer identifies the platform as ANYmal and links uPathWay, Elewit/Red Eléctrica and the Fuencarral project. Does not establish generation C, D or X, independently verified results, routine operation or human-intervention frequency.

The supplied [public video](https://www.youtube.com/watch?v=uM1KhWhh47w) is retained only as an unreviewed supplementary lead. No transcript, sampled frames, date, intervention estimate or performance result is inferred from it. Correspondence, personal contacts and identifiers were not used or copied.

## Native write and readback

The current user instruction authorises the native write followed by a review PR. Each immutable plan and its separate private payload was frozen and validated before the corresponding write; the plans were not merged first. The initial plan `WP-20261215-asumo-fuencarral-pilot` appended 19 cells at A28:S28 after fresh identity, header and vacancy checks. The exact native table extends to A1:S28; row formatting, three provenance/variant/hold notes and the new row height are retained without assigning a model link.

Final review found ambiguous sentence fragments in the source exclusions. The separate one-cell plan `WP-20261215-asumo-fuencarral-source-limits` changes only Q28 to say “Does not establish” explicitly for all three source scopes. The initial plan is preserved unchanged; this follow-up creates no second case. Its readback has zero differences and the other 18 target cells are unchanged.

Final native CellData and independent plain values agree on all 19 cells: 17 nonempty values, two unknowns left blank, zero differences. The 513 cells of the prior case table retain their values and stored formatting, notes, validation and hyperlinks. The native table's derived bottom edge moves off its former last row A27:S27 when it extends; this expected effective-border change is recorded explicitly. No whole-workbook comparison is claimed.

The Google-rendered Sheet was checked at 100% in the hidden browser for identity, empty model list, pilot stage, description, limitations and the internal gate. Complete final source JSON was checked through native CellData; the fixed-width source column does not display the full array at once.

A fresh six-tab native export exactly reproduces the existing public snapshot: 25 cases and unchanged content SHA-256 `06d666f85a1f430b3d763f61b2b7df78b5304f456e08d525a9212b829167bc58`. Both internal cases remain omitted. A separate in-memory review projection exposes this ASUMO case alone and passes the existing schema with 26 public cases, preserving all old public cases and every other collection. No public file was generated or native gate promoted by that check. The 45 existing focused tests for workbook plans and Other Robots, including synthetic HTTP/MCP access checks, pass.

## Review and release boundary

This PR contains review records and immutable plans only. It changes no public data, generated page, API, MCP, Worker or D1 state. Do not merge it as a content release, promote the native gate, publish Pages, deploy a Worker or run a D1 operation under this request.

A later authorised release must reread the same case by ID, resolve the review, preserve `pilot` and the unassigned variant unless new direct evidence justifies a scoped change, promote the internal gate under a separate plan, and export from the fresh master through normal review. Current continuity, human intervention and independently verified performance remain open. No new contact is authorised here.

The weekly state retains both plans as written with a publication hold. Existing handoffs, newsletter states and unrelated assignments are preserved.
