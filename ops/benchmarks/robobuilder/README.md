# RoboBuilder Atlas addition, 9 December 2026

Authorisation: Javier approved the RoboBuilder addition via Codex. A narrow extension of the existing evaluation
and learning-data atlases, without a new category, robot/deployment entry, newsletter edit or Claude usage.

## Sources and scope

- [Official project](https://ghadinehme.com/robobuilder.github.io/), hardware-loop example linked rather than copied.
- [Preprint v1](https://arxiv.org/html/2611.23855v1), §3 protocol, §4 results, Figure 3 (Bumps L2), Tables 12, 13 and 23.
- [Pinned dataset card](https://huggingface.co/datasets/DeCoDELab/RoboBuilder/blob/55b80cf4a125ba760c37f1a4894f7ce37fb64ce1/README.md).
- [Official dataset-server sizes](https://datasets-server.huggingface.co/size?dataset=DeCoDELab%2FRoboBuilder).

The main narrative is `/benchmarks/robobuilder/`. `/benchmarks/results/robobuilder/` is the normal numeric observation
page. Datasets has one linked data passport; Simulators has a contextual calibration link, not an engine or lab.
No duplicate RoboBuilder record existed in either catalogue before this batch.

Three physical observations are transcribed, with separate comparability groups and unknown run dates left empty:
initial public-part-data simulator cohort 0 crossings / 15 designs (44 repeated physical tries); later learned-simulator
L1/L2 population, 18 failures before and 5 after one failure-video/redesign/retest round on the same courses. Its
denominator 67 is derived from Table 23 (39 L1 + 28 L2), not from Table 13's 19 loop cases, which include one excluded
Sonnet Light design. Same-course recovery is not unseen-design generalization. Simulated L1 Cross+Print success
and humanoid capability are separate measures and are not numeric observations of this batch.

Eight dataset quantity records preserve distinct scopes: paper v1 16,427 simulations, 12,774 distinct designs and
461 real videos; pinned release 16,850 simulation rows, 13,534 robot rows, 296 final-design rows and 417 physical-try
rows; the same card's introduction says 416 real videos. The discrepancy is unresolved. A physical-try row is not a
verified unique video or robot, and none of these numbers is converted to operating hours. The tables overlap.

## Master and projections

`2026-12-09-native-readback.json` contains the exact new public native rows re-read after writing: Benchmarks one,
Benchmark Results three, Datasets one, Dataset Metrics eight. Native table ranges and existing row formats were
extended in place. Workbook identity and full exports remain private and are absent from this repository.

The benchmark exporter accepts the new dataset's native receipt for reciprocal-link validation during additive
publication by id. Every previous benchmark, result, dataset and quantity remained byte-equivalent at the object level.
The learning-data snapshot was regenerated from the native export through `atlasFromExport`, and only one resource
and eight quantity records were added. Profile result values and denominators resolve from the benchmark snapshot;
its release counts resolve from the data snapshot. The profile specification contains references and sourced prose.

Evidence events record the addition as batch `robobuilder-2026-12-09`, initially unsealed. A publication receipt must
be added only after its real Pages deployment and public URL have been verified.

## Backend synchronisation

New reciprocal links cannot pass validation with only one half imported. `import-workbook.yml` now offers
`benchmarks-datasets`, naming only `benchmarks`, `benchmark-results`, `datasets`, `dataset-metrics`. The deployed
scoped importer already supports this atomic combination; no Worker code, credentials or runtime deployment changes.
`benchmark_ids=bm-robobuilder` preserves every other benchmark and result. The dataset pair uses its existing scoped
replacement contract. Before apply, inspect a production dry run: proceed only if the diff contains the intended one
benchmark, three results, one dataset and eight metrics, with no changed or removed records. If other dataset changes
appear, investigate rather than importing them as part of this batch.

After CI and merge, verify Pages; dry-run and apply the scoped import once; then re-read the four D1 tables and both
published atlases through API/MCP. No arbitrary SQL, full workbook import or shared secret is needed.

## Verification

`tools/test-benchmark-profile.mjs` tests source references, physical cohorts, zero versus absent, data-version scope,
all three entry links and additive publication with reciprocal links. `server/test/import-scoped.test.js` tests atomic
new links, the read-only dry run, refusal of half-scopes and preservation of existing row bytes. Existing Atlas filter,
pagination, configuration, event and CSP checks remain in force.

`node tools/verify-robobuilder.mjs [--base https://whyhumanoid.com] [--shots <dir>]` opens the actual Benchmarks,
Datasets and Simulators entry links, the numeric observation and the return link to the data passport at 320, 390,
768 and 1440 px, with and without JavaScript. This runs headlessly and does not take the user's keyboard focus.

Limits: source-reported experiments, no physical replication; no audit of all released media for uniqueness. Native
cell values, formats and table ranges were re-read through Sheets; an interactive visual inspection of the workbook
was not used. Website screenshots were inspected at mobile and desktop widths.
