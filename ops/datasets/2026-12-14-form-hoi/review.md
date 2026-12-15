# FORM-HOI: source review and native-write handoff

This change proposes one resource, `ds-form-hoi`, and nine quantities. The approved native plan has been applied once and independently read back. The PR is for review only: merging, Pages publication and D1 remain deferred by Javier. Do not replay the native write.

## Evidence scopes

| Scope | Hours | Episodes | People | Objects | Object categories |
|---|---:|---:|---:|---:|---:|
| Paper v1 human corpus | 43.6 | 5,325 | 50 | 96 | 77 |
| v0.1.0 cleaned release | Approximately 29.144 | 4,135 | 22 | 61 | Unknown |

Sources: [official project](https://nvidia-isaac.github.io/FORM-HOI/), [paper v1 sections 5 and 6.3](https://arxiv.org/html/2612.15683v1), and [NVIDIA dataset card](https://huggingface.co/datasets/nvidia/form-hoi), Version and Dataset Quantification. Each four-view episode is counted once. The cleaned release excludes held-out object sequences; the two scopes overlap and are not added. The unsupported 72-hour expansion is excluded.

The corpus is human capture. G1 with Dex3 policy learning and evaluation in section 6.3 is simulation, not physical robot performance or a customer deployment. CARI4D is a reconstruction method, not a second dataset identity. PHUMA and LAFAN1 remain separate resources without an asserted parent relationship.

The card states CC BY 4.0 and requires accepting conditions for file access. No gated files were downloaded and no conditions accepted. The cleaned-release date, its category count and the availability or quantity of downloadable retargeted trajectories remain unknown. The chronology uses the first paper submission, 9 December 2026; it is not a data-release date. Content review is pinned to requested v1, while the submission history also lists v2.

## Native write and proposed projection

The unchanged plan is under `ops/weekly-update/plans/`. The public summary here contains only counts, public evidence and private-receipt hashes; native workbook identifiers, links and exports stay outside Git.

Native readback verified 199 values, including nine native numeric values, 15 unlisted blank cells, 214 formats and 3,312 prior or neighbouring cells. Only the two native tables were extended and new-row heights adjusted. The fresh private XLSX export independently reconciles all 199 values. Four exported ranges were rendered for legibility because the Google browser connection was unavailable; native table colours and column types were separately checked through the native API.

The proposed Atlas preserves every earlier resource and quantity, all seven provider profiles and all benchmark links: 46 to 47 resources, 82 to 91 quantities. Only the Datasets chronology changes; the homepage change is its generated projection. Datasets uses its own public snapshot, not a generic preview refresh. No production import, Worker change, access change, newsletter action or deployment is included.

The state handoff records the completed write and explicit publication hold. This draft must remain unmerged until Javier authorises publication. D1 has not been run.
