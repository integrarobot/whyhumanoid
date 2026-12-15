# La Rábida laboratory cell: case review

Request `WH-20261215-GMV-LA-RABIDA-MASTER-CLAUDE`, 15 December 2026. Plan `WP-20261215-la-rabida-historical-case-01`.

**Status: written to the master and read back by Codex; awaiting review.** The case is `internal`, so it is not public.

- **Plan and review:** Claude.
- **Native write and readback:** Codex. The plan names Claude as writer, as first assigned. Claude had no native Google Sheets write tool, so Javier later authorised Codex to apply and read back only this frozen plan.
- **Evidence:** the write and readback results below come from Codex's summary, which is tied to the plan and payload hashes. Claude has not read the master directly or seen the full native receipt.

## Case as written

One row in Other Robot Cases, `A29:S29`, with ID `OR-C-CEPSA-LA-RABIDA-UR5E`.

| Field | Value | Basis |
|---|---|---|
| Operator | Cepsa (now Moeve) | Cepsa in the 2022 sources; Moeve's history page for the change of name |
| Site | Analytical Services, La Rábida Energy Park, Palos de la Frontera, Huelva, Spain | GMV article |
| Technology partner | GMV, named in the description | GMV article and award entry |
| Model link | Empty, pending | The award entry names a UR5e, but there is no reviewed UR5e model record. UR20 is not a substitute |
| Family | `arms-workcells` | Existing family. The contract allows a case at family level |
| Task and sector | `manipulate`, `energy_utilities` | Case study, page 2; operator |
| Status | `operation`, shown to readers as "Operation reported" | Limited in the text to the 2022 sources |
| Control mode | Empty | See "Points to check" |
| Evidence origin | `operator` | Cepsa case study, hosted by GMV |
| Reported date | 2022-11-07 | Date of GMV's article, not of commissioning |
| Humanoid coexistence | `none_reported` | No source describes a humanoid |
| Review status | `internal` | D1 import and publication deferred by Javier |

## Sources

Claude opened all four public pages on 15 December 2026.

| Source | Supports | Does not support |
|---|---|---|
| [GMV article](https://www.gmv.com/es/comunicacion/noticias/cobot-un-brazo-colaborativo-pionero-para-los-laboratorios-de-cepsa), 7 November 2022 | Installation at La Rábida; Cepsa as user, GMV as technology partner | Commissioning date; current operation |
| [Cepsa case study](https://www.gmv.com/sites/default/files/content/file/2022/11/07/111/case-study-cobot-laboratorio-cepsa.pdf), undated | Opening and emptying containers; purpose-built gripper; control panel; enclosed room; declared capacity of more than 250 samples a day | Sustained volume; measured gain; staffing |
| [enerTIC award entry](https://enertic.org/automatizacion-del-proceso-de-eliminacion-de-muestras-del-laboratorio-con-el-uso-de-cobots-para-ser-mas-seguros-eficientes-y-productivos/), no date shown | UR5e identification, as the participants state it | Independent verification. Its project period is not a commissioning date |
| [Moeve history](https://www.moeveglobal.com/en/the-company/moeve-history), undated | Cepsa became Moeve in 2024 | Anything about this installation |

## Points to check

1. **Autonomy.** Page 4 of the case study describes enabling autonomous use of the robot in an enclosed space. The handoff did not mention this. The control mode stays empty, as instructed, because supervision and intervention are not described. The limitations mention the statement so that readers are not misled.
2. **enerTIC date.** The page shows no publication date, but its embedded metadata says 13 September 2022. The case keeps the date empty.

## Checks

| Check | Result |
|---|---|
| Plan contract, with the private payload | Pass: 1 operation, 19 cells |
| Case against the current Other Robots validator, in memory, as if published | Pass: no problems; the other 25 published cases unchanged |
| Same case as `internal`, in memory | Kept out: 25 published cases and the same content hash |
| Headers, existing keys and row 29 empty | From Codex's read-only native check, based on the workbook as modified at 16:22:54 UTC on 15 December |
| Codex's read-only preflight against bounded native values of Other Robot Cases | Pass: 19 cells to write, 0 already written, 0 conflicts. It does not compare the whole workbook, and it is neither a write nor a readback |
| Native write, Codex | 19 cells written |
| Plain-value readback, Codex | 19 checked, 0 differences |
| Native cell readback, Codex | 19 checked, 0 differences; the reported date is stored as text |
| Other values in the case tab, Codex | 0 unrelated changes; the rest of the workbook was not compared |
| Formatting of neighbouring rows, Codex | 0 differences in the two existing rows checked |
| Native table, validation and hold note, Codex | Table extended by one row, validation preserved, hold note verified |
| Visual check, Codex | Case identity and internal review control seen in Google Sheets |
| Fresh six-tab export | Not done; the in-memory check used the published snapshot |

## To finish

1. Review this PR, in particular the two points above.
2. Link the exact UR5e model in a separate review, once that model has a record.
3. Promotion from `internal`, D1 import and publication need a separate decision by Javier.

This change touches no public data, page, API, MCP, D1 or production setting.
