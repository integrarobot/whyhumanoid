# Benchmark aggregator: index, analysis and evidence

Requested by Javier on 14 December 2026. Replaces the stacked launch-style introductions with one page title and a continuous three-level reading order. Product text is English.

## Reading order and retained views

1. One H1, a purpose-led introduction, the numerical coverage count as a single number, and every benchmark linked by name. Mobile shows the names, with two readable columns. Index links open the permanent benchmark record, with its source links.
2. Analysis: benchmark publication and within-protocol result timelines; physical-robot comparisons by embodiment; AA-Robotics-Sim score/cost and elapsed-agent-time plots; matched POLARIS simulation/real progression; model coverage and evidence grades; physical measurements, protocol examples, model passports, comparator, industrial evidence gaps, Poke and Wiggle, Physics IQ, capability landscape and within-group comparison. Each introduction explains the decision it supports and the interpretation of its measurements.
3. Source observation tables and the complete benchmark records. All old observation IDs, result pages, graphs, tables and benchmark anchors are retained. The methods remain available in the analysis level. Launch accounting and descriptions of where earlier content moved are removed.

Source values stay on their original scales. There is no universal model ranking, causal claim about a model change, inferred physical transfer, significance claim or deployment guarantee. The proposed identity registry remains under review. Existing comparison and evidence-event contracts are unchanged.

## Source review

All 36 prior resource source pages were retrieved on 14 December. Six JavaScript-only pages were additionally rendered: RoboArena, RoboDojo, MolmoSpaces, SpatialBench, ManiSkill and CurrentDojo (new). This is a source screening, not a claim that every external leaderboard or publication has been fully re-extracted. Versioned historical results remain versioned historical results.

Three resources are added: CurrentDojo, Embodied First Exam and EFE-98. Numerical extraction gaps for RoboLab and HumanoidDojo are resolved with selected, explicitly versioned paper tables. Result counts rise from 3,282 to 4,160; benchmarks from 36 to 39, all with numerical results. The 3,282 prior observations are identical field by field. Only six obsolete review/coverage cells in the two formerly unextracted catalogue records change.

| Resource | Reviewed numerical source and scope | New observations |
| --- | --- | ---: |
| CurrentDojo | Blog success/latency/cost table and embodiment progress figure; four named releases, four robots and task-weighted overall records | 76 |
| AA-Robotics v0.1 | Artificial Analysis's original 12 December post: Astra 6.3 score 96, Astra 6.2 score 79, Astra 6.3 mean task time 22 min | 3 |
| Embodied First Exam | Official 481-core-task overall leaderboard; separate Runtime seven-task demonstration | 12 |
| EFE-98 | Playground's direct 98-test runs for Astra 6.3 and 6.2; estimated telemetry and projected older baselines excluded | 2 |
| RoboLab | Paper v1 Table I, whose footnote identifies the older 80-task evaluation; no relabelling as RoboLab-120 | 70 |
| HumanoidDojo | Paper v1 Tables 1, 4, 6 and 11: Main environment and task scores, Dex, Real; tactile and efficiency studies not extracted | 715 |

## Important source boundaries

- CurrentDojo's detailed blog table differs from its X announcement in latency. The detailed table is used, including its definition (response times from first-attempt successful rounds, then tasks weighted equally). GPT-6.3 inference cost combines billing and usage estimates. Partial recordings are not a full denominator and do not establish an E4 grade.
- AA's new post does not specify exact harness, effort, per-task scores, repetitions or uncertainty. Its December records do not inherit October settings and stay in a separate comparability group. The original post timestamp is 12 December UTC, even when a secondary page describes it as 11 December.
- Runtime's four solved tasks out of seven selected EFE tasks are a simulation demonstration. They are not a full-exam result or a physical-safety test. The additional user-supplied personal post repeats the CurrentDojo announcement and is not another benchmark.
- EFE's official overall measure requires each core task to pass every applicable mode. EFE-98 is a separate fixed Standard-mode short form. Its older projected baselines use 96 matched tests; they are not added as 98-test direct runs. No estimated cost or time is imported.
- RoboLab's paper mixes an explicitly older 80-task Table I with appendices describing 120- and 79-task cohorts. Only Table I is transcribed in this batch, explicitly as the older version. It is not presented as the current leaderboard.
- HumanoidDojo has no GPT-6.3 result in the reviewed paper. Different fine-tunes, Main, Dex and Real stay separate. Task aggregates and task observations can describe the same trials; observation counts are not experiment counts.

## Sources

- [CurrentDojo](https://current-robotics.com/blog/currentdojo), [partial recording manifest](https://huggingface.co/datasets/JeffChen2001/currentdojo-recordings), [launch post](https://x.com/Curr_Robotics/status/2131779023445594551).
- [AA original post](https://x.com/ArtificialAnlys/status/2131542968603668871), [physical-arm protocol](https://artificialanalysis.ai/articles/aa-robotics), [simulated G1 protocol](https://artificialanalysis.ai/articles/aa-robotics-sim).
- [EFE official leaderboard](https://www.embodied-first-exam.ai/leaderboard/), [code and protocol](https://github.com/mll-lab-nu/embodied-first-exam), [Runtime selected demonstration](https://x.com/runtimesi/status/2131592184004755529).
- [EFE-98 protocol and results](https://www.withplayground.ai/leaderboard/benchmarks/efe-98).
- [RoboLab paper v1](https://arxiv.org/html/2604.09860v1), [HumanoidDojo paper v1](https://arxiv.org/html/2612.11989v1).

## Publication and verification

Native master writes and readback precede publication; original rows, links, table types and banding are preserved. Formatting is checked through native metadata, without changing application focus; this does not claim Google-rendered visual verification. Backend scope is the six affected benchmark IDs only, with dry run before apply and no deletions. The static export and source archive metadata are reviewed before CI, PR merge and Pages. Evidence-event milestones remain unsealed until public verification supplies a real publication receipt. The final delivery record carries the actual PR, CI, Pages, backend and public verification outcomes.
