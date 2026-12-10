# Robotics Evaluation Atlas: model identity and evidence grades (contract benchmark-identity/1)

Phase 1 of the evidence layer approved by Javier on 10 December 2026. It answers two questions the Atlas could not:
which results are about the same model or checkpoint, and who ran and reported each result. It adds no result
values and no new facts, and it changes no API, MCP tool, D1 table, access rule or price.

On /benchmarks/ it adds the static section «Evidence grades and model identity» (`#evidence-grades`,
`tools/benchmark-identity-view.mjs`, `assets/benchmark-identity.css`) above every existing Atlas view, which stay
unchanged below it (Javier, 10 December 2026). It reads only `data/benchmarks/identity.json` and the Atlas snapshot,
needs no JavaScript and never ranks models.

## Files

| File | Role |
| --- | --- |
| `tools/benchmark-identity.json` | Reviewed registry: families, models, checkpoints with source aliases, and reporter rules. Edited by hand and reviewed. |
| `tools/benchmark-identity.mjs` | Validator and exporter. `--check` fails if the registry is invalid or the export is out of date. |
| `data/benchmarks/identity.json` | Public projection: one row per Atlas result (`id`, `checkpoint_id`, `reporter_id`, `grade`, `grade_reason`), plus the registry, counts and the queue of unresolved names. |
| `tools/test-benchmark-identity.mjs` | Regression tests, in CI. |

## Identity

Three levels, each with a stable prefixed id that is never reused or renamed:

- **Family** (`mf_`): a line of work, such as π0 or GR00T. `kind` from a closed list.
- **Model** (`md_`): a named release inside a family, such as π0.5 or GR00T N1.7. A model whose version a source does
  not state gets its own model (`md_gr00t_unstated`), never the nearest named one.
- **Checkpoint** (`ck_`): the weights a result actually used. Different fine-tunes, joint-position variants, training
  stages or per-benchmark training are different checkpoints. `adaptation` is one of `api_model`, `fine_tuned`,
  `trained_per_benchmark`, `zero_shot` or `not_stated`.

An **alias** is the model name exactly as one benchmark writes it (`benchmark_id` + `model`). It must exist in the
Atlas and belongs to one checkpoint only. `basis` records why it was mapped:

- `same_label`: the source uses the checkpoint's own label.
- `label_variant`: the same label in another spelling or with an embodiment suffix (for example `π₀.₅ DROID`).
- `source_description`: the source's protocol or configuration text identifies the checkpoint.

A name that cannot be mapped with one of those bases stays unresolved and appears in `unresolved_names`. Rules:

- Never map by substring or by family resemblance. `π0.5` on RoboColosseum's fine-tune track and `pi05-droid` are
  different checkpoints.
- A language-model agent reached through an API is one checkpoint per named model; harness, prompt and robot stay
  in the result's own configuration fields.
- Team entries, compound systems (`+` planners) and unnamed baselines are left unresolved until a source names the
  weights.

## Reporter rules and grades

Each reporter rule covers the results of one benchmark whose `source_url` starts with `source_url_prefix`
(optionally narrowed by text that `model_configuration` includes or excludes). Every Atlas result must match exactly
one rule. `role` is one of:

| Role | Meaning | Grade |
| --- | --- | --- |
| `method_authors` | Authors of a method or model that the same source evaluates. | E1 |
| `leaderboard_submissions` | Rows entered on a leaderboard by the team that built the model. | E1 |
| `benchmark_authors` | Benchmark authors running baselines. | E2 |
| `central_evaluator` | One evaluator runs every model under one protocol. | E3 if `conflict_of_interest` is `false`; E2 if it is `true` or not reviewed (`null`); E4 with `per_trial_records: true` and at least 30 evaluations for the result |
| `independent_replication` | A separate party reproduced the result under the same protocol. | E5 |
| `not_reviewed` | Who ran the evaluation is not reviewed yet. | Not graded |

`conflict_of_interest: false` is allowed only for a central evaluator and only when the source shows that the
evaluator has no model of its own in that benchmark. A grade describes who ran and reported an evaluation. It is
not a quality score of the model, it does not rank results, and it never upgrades a vendor claim into a measurement.
E0 is reserved for a claim without a checkable primary source; the Atlas does not accept such rows, so none exist.

## Review

`review_status` is `proposed` until Javier or Codex review the registry; then `reviewed`, with `reviewed_by` and
`reviewed_at`. Public text (`name`, `label`, `evaluator`, `basis`) follows the reader-text rules and
`PUBLIC_TEXT_RULES`. A new Atlas result whose source has no reporter rule fails CI, so it cannot go unreviewed.

## Refresh

After every Atlas export (`tools/export-benchmarks.mjs`):

```
node --no-warnings tools/benchmark-identity.mjs            # rewrite data/benchmarks/identity.json
node --no-warnings tools/benchmark-identity.mjs --check
node --no-warnings --test tools/test-benchmark-identity.mjs
node tools/check-public.mjs
```

If the check fails because a new source has no rule, add the rule (with its basis) before publishing. New names
fall into `unresolved_names` and are mapped in a later review; they never block publication.

## Next phases (not in this contract)

Embodiment and harness identity, grades inside each result view, API and MCP exposure, and any index. Each
needs a separate decision.
