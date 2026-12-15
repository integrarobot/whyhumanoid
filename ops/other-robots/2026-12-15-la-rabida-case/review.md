# La Rábida laboratory cell: case review

Request `WH-20261215-GMV-LA-RABIDA-MASTER-CLAUDE`, 15 December 2026. Plan `WP-20261215-la-rabida-historical-case-01`.

**Status: prepared, not written.** The master is unchanged by this task. There is no write receipt, no native readback and no visual check, because Claude's session has no native Google Sheets write tool. The plan and this review are ready for checking.

## Proposed case

One new row in Other Robot Cases, `A29:S29`, with ID `OR-C-CEPSA-LA-RABIDA-UR5E`.

| Field | Proposal | Basis |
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
2. **enerTIC date.** The page shows no publication date, but its embedded metadata says 13 September 2022. The proposal keeps the date empty.
3. **Table range.** Read the native table range again before writing. The basis gives the table name but no range.
4. **Date cell.** `REPORTED DATE` must be stored as the text `2022-11-07`, not converted to a date.

## Checks

| Check | Result |
|---|---|
| Plan contract, with the private payload | Pass: 1 operation, 19 cells |
| Case against the current Other Robots validator, in memory, as if published | Pass: no problems; the other 25 published cases unchanged |
| Same case as `internal`, in memory | Kept out: 25 published cases and the same content hash |
| Headers, existing keys and row 29 empty | From Codex's read-only native check, based on the workbook as modified at 16:22:54 UTC on 15 December |
| Codex's read-only preflight against bounded native values of Other Robot Cases | Pass: 19 cells to write, 0 already written, 0 conflicts. It does not compare the whole workbook, and it is neither a write nor a readback |
| Native write, both readbacks, comparison of earlier cases, visual check | Not done |
| Fresh six-tab export | Not done; the in-memory check used the published snapshot |

## To finish

1. Claude gets an approved native write channel, or Javier decides again who writes.
2. Refresh headers, duplicates and vacancy; write row 29 and the hold note; read back all 19 cells in two ways; confirm that earlier cases are unchanged.

This change touches no public data, page, API, MCP, D1 or production setting. Publication needs a separate decision by Javier.
