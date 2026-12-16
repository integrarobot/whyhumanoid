# ROCKnWOOL: one-cell summary scope correction

Corrective plan `ops/weekly-update/plans/WP-20261216-rocknwool-summary-scope.json`, task `WH-20261216-ROCKNWOOL`. **Plan only. No master write, D1 import or publication until independent Codex review, exact-head CI and merge.**

The written plan `WP-20261216-rocknwool-data-provider` and its payload are unchanged and immutable. Its native write was re-read by Claude from a fresh read-only master export (modified 2026-12-16T14:43:34.432Z): 24 cells, 0 differences; a preflight of that plan now reports 24 already written, 0 conflicts. This baseline is an observed export, not a reconstructed comparison baseline. Compared with the 09:15Z export it also contains the concurrent, separately authorised Flexion write (`Software!C43`, plan `WP-20261216-flexion-fuse-reflect-v15`) and live-market numeric fields in Humanoids and Investment; none of them is written, published or imported by this task.

The written SUMMARY grouped batch QA reports with optional on-request items. The spec sheet (Deliverables, QA report) and the delivery-formats page (QA report) describe a QA report with every batch, as QUALITY_ASSURANCE already records. This amendment is one `update_cells` operation on `Dataset Providers!D9`, keyed to `dsp-rocknwool`, with the exact current SUMMARY as expected previous value (HMAC). The corrected text remains a supplier description, not evidence of QA on any actual batch.

Checks on the fresh export: plan `check` with the private payload, `preflight` (1 to write, 0 conflicts) and `simulate`. The simulation differs from the export only in `Dataset Providers!D9`. On it, `export-datasets.mjs` keeps 47 resources and 91 quantities, the seven earlier providers are byte-identical, the profile keeps its "Not yet verified" sentence, evidence status, dates, sources and IDs; `server/test/data-supply.test.js` and `data-atlas-public.test.js` pass.

Public plan SHA-256 `58ac8c6740dcce036fe76ac5568ea995481168572aba870586972988d79cdf64`; private payload SHA-256 `0f8584475094fb2a0a5aa1360e14427d91eaa5055352bfebffbf76fefe299e87`, delivered privately outside Git. Repeat preflight against a fresh export before writing.
