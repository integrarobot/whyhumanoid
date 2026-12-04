# End-to-end synthetic Planner verification

Verified in production on 4 December 2026, using the existing fictional hotel project and its owner's normal browser session. This was a functional test of the deployed product, with one authorised paid visual-analysis request and fresh MuJoCo computation. No product deployment was needed.

## Evidence to comparison

The existing 201,869-byte WebM original has SHA-256 `396d22e1270f01cae955c17b3b2a777e39f725b7ba4a66c33d0ea240203ad9e3`. Its private attachment manifest stayed unchanged. The same fingerprint was registered as an operation-evidence source and matched again when opening the original beside the physical scene.

Three frames at 0, 2.1056 and 4.911003 seconds were explicitly selected for the deployed OpenAI analysis. It returned cart positions, route features absent from the drawing, and handling/hygiene steps not shown. Three proposed observations were explicitly saved and reviewed against the synthetic animation. They retain `ai_interpretation`, time references and limitations; none is a complete accepted cycle or a measurement.

Two distinct source models, G1 LSY rigid-hand research configuration and H2, were linked to separate draft case options. Both used the same assumed 2 kg load and 0.8 contact coefficient, with a sensitivity condition of 2.4 kg and 0.6. Walking command was 0.5 m/s, ideal connector limit 80 N and the provisional model target 1 m. These are experimental settings, not measured hardware capabilities.

## Recorded results

MuJoCo 4.0.1 executed four fresh runs. Runtime fingerprint: `737f64419973dc2f6221dd5ae7bc24a8151aa7e7ac3fe63465420a3fa239366d`.

| Source configuration | Condition | Maximum sampled travel | Simulated duration | Recorded checks |
|---|---|---:|---:|---|
| G1 research | 2 kg / 0.8 | 2.669822 m | 6 s | Met |
| G1 research | 2.4 kg / 0.6 | 2.649756 m | 6 s | Met |
| H2 source | 2 kg / 0.8 | 2.503378 m | 8 s | Met |
| H2 source | 2.4 kg / 0.6 | 2.347227 m | 8 s | Not met: source controller check |

The H2 sensitivity run reached the travel target, but `source_controller_checks` was false. It is retained with the other results and an investigation action. No fall or motor-cap breach is inferred. Different source geometry/controllers/durations preclude a hardware ranking or a production cycle-time comparison.

## Comparison to pilot

Computation and evaluation did not save automatically. Explicit save created one immutable comparison with its video, task, reviewed observations, two option snapshots and all four result traces. Each G1 trace has 31 samples and each H2 trace 41. The agent read view exposes the same evidence and results.

The actual pilot preview identified the existing pilot and offered review rather than replacement. An explicit delegated draft edit merged the references, results, model gaps and follow-up actions into that same pilot. Its original scope, 40-mission measures, 95% intervention-free target, contact stop condition and eight-week decision horizon were retained. No requirement was validated and no option selected.

Production browser reload and the independent private agent read both showed revision 16, five evidence records and the same draft pilot. The comparison stayed current and byte-for-byte unchanged across the pilot edit. Twenty-one acceptance assertions passed, covering original hashes, provenance, source/task/option links, fresh traces, failure retention, sampled metrics, read-only preparation, immutable save, preserved original records, pilot references and reload persistence. The existing diagnostic request stayed unchanged.

## Decision limits

This verifies the software path on synthetic data. The available physics catalogue has no AMR model and supports loads only up to 5 kg. The project's AMR-versus-humanoid decision, 30 kg trolley, 45 m route and manual door remain unmodelled. Twenty knowledge gaps remain in the fictional case. Two open actions cover the H2 controller check and real-task/AMR modelling before a pilot can be agreed.

No purchase, payment, new report request, accepted pilot, migration, workbook import or change to access controls was made. The fictional working case and private receipts are retained for review; no real client material was used.
