# Source-linked visual evidence explorer

11 December 2026. Implements the parts of the shared Artificial Analysis proposal that can be drawn from the existing public Atlas and proposed identity registry. Source proposal: `ops/benchmarks/artificial-analysis-proposal-2026-12-11.md` (exported by Claude in PR750); original mockups are archived alongside it and remain outside the public site.

The new `#physical-ai-explorer` appears immediately after the page title and introduction, before identity/evidence grades and all earlier Atlas views. All prior page text, results, IDs and data remain; only stable anchor IDs are added to the existing model details. No index, guessed identity or new measurement is introduced.

## Views and joins

- **AA-Robotics-Sim performance versus model cost**, and an expandable performance-versus-elapsed-agent-time chart. Join by exact model name, full configuration, benchmark version and embodiment. The two GPT-6.2 Sol effort settings never share telemetry. Nine configurations have cost; the tenth remains explicitly missing. Scores cover 100 core episodes, telemetry 110 episodes including the bonus task. No cost-per-success calculation or efficiency frontier is inferred from those unequal populations. Each axis is the source's native metric. Source uncertainty stays in the values table; it is not reconstructed or reinterpreted.
- **POLARIS simulation versus real-robot progression.** Match exact policy name, configuration, version, embodiment, task, metric, unit and source URL; require at most one counterpart. Thirty policy–task pairs, task colours and optional task highlighting. Values are staged task progression, not binary success. The diagonal marks numerical equality; no pooled correlation, simulator-validity claim or humanoid-transfer claim. Source files disagree about correlation metadata. No intervals are synthesized.
- **Model-release coverage matrix.** Alphabetical models, only explicitly mapped checkpoints. Multiple checkpoint variants can belong to one release; cell grades remain mixed when needed. Missing cells mean no mapped observation, never zero performance or evidence of no test. Each populated cell links to an existing observation, each release name to its checkpoint/source-name details. The proposed registry stays under review.
- **Entry links** to existing evaluated configurations and industrial evidence gaps. No replacement comparison contract.

## Delivery

`tools/benchmark-explorer-view.mjs` renders static SVGs and source-linked tables using only the two existing JSON snapshots; no additional data projection or embedded dataset. `assets/benchmark-explorer.js` only highlights a task and opens a model's native details when linked by hash. All values and source links work without JavaScript. No network request is added by the enhancement. Source records, API, MCP, Worker, D1, access rules, prices and the master stay unchanged.

Charts reject out-of-domain values rather than drawing a misleading point off-axis. Ambiguous joins fail the build. `tools/test-benchmark-explorer.mjs` checks exact joins, absent data, unresolved identity exclusion, source-link destinations, static readability and progressive enhancement; it is in CI. The existing identity/UI/CSP tests also apply. The previous observation picker now fits at 320 pixels.

The full page remains larger than the proposal's 150 KB aspiration because Javier explicitly requires preserving all previous content below. The new layer adds visual summaries and links, not a second dataset. A future split of the old material would need a separate decision.

## Outstanding proposal work

Native master identity/embodiment/harness tables, full registry review and unresolved aliases, source archiving/recapture, robot measurements from independently checked primary sources, capability indexes and own measurements are separate data and product work. The original proposal explicitly left strategic positioning, an own index and own measurement as Javier's decisions. This UI neither settles those decisions nor presents the original roadmap as complete.
