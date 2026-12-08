// Generates ops/agentic-operations/pilot/2026-12-08-native-write-payload.json (WH-AGENTIC3 proposal for the native master
// write; public content only, never served). node ops/agentic-operations/pilot/2026-12-08-native-write-payload.mjs <out.json>
import { writeFileSync } from 'node:fs';
const J = JSON.stringify;
const CHECKED = '2026-12-08';
const PAW_BLOG = 'https://pokeandwiggle.com/blog/agentic-robotics';
const PAW_LB = 'https://pokeandwiggle.com/leaderboard';
const ENPIRE = 'https://research.nvidia.com/labs/gear/enpire/';
const RC = 'https://robocurve.org/blog/codex-vs-inspect-robots/';
const st = (value, locator) => ({ basis: 'source_stated', value, locator });
const ne = (missing_reason) => ({ basis: 'not_established', value: null, missing_reason });
const na = (missing_reason) => ({ basis: 'not_applicable', value: null, missing_reason });
const role = (development, runtime) => ({ development, runtime });
const yes = (value, locator) => ({ ...st(value, locator), performs: true });
const unk = (why) => ({ ...ne(why), performs: null });
const kind = (cell, k) => ({ ...cell, kind: cell.basis === 'source_stated' ? k : null });

// ---- Benchmarks and Benchmark Results (receipt shape for --add-from) ----------------------------------------------
const BH = ['NAME','URL','DESCRIPTION','BENCHMARK_ID','CATEGORY','EVALUATES','ENVIRONMENT','TASKS','METRICS','PROTOCOL','RELATED_DATASET_IDS','RELATED_DATASETS_URL','LEADERBOARD_URL','CODE_URL','SOURCE_URL','SOURCE_LOCATOR','CHECKED_AT','REVIEW_STATUS','LIMITATIONS','PREVIOUS_CATALOGUE_DESCRIPTION','EMBODIMENT','CAPABILITY_TAGS','KEY_FINDING','RESULTS_COVERAGE','PUBLIC_DATE','PUBLIC_DATE_PRECISION','PUBLIC_DATE_MEANING','PUBLIC_DATE_SOURCE_URL','PUBLIC_DATE_LOCATOR','PUBLIC_DATE_CHECKED_AT','PUBLIC_DATE_NOTE'];
const RH = ['RESULT_ID','BENCHMARK_ID','BENCHMARK_VERSION','MODEL','MODEL_CONFIGURATION','TRACK','ENVIRONMENT','EMBODIMENT','TASK_SCOPE','METRIC','VALUE','UNIT','DIRECTION','N_EVALS','UNCERTAINTY','TRAINING_DATA','CONDITIONS','COMPARABILITY_GROUP','RESULT_DATE','DATE_MEANING','SOURCE_URL','SOURCE_LOCATOR','CHECKED_AT','EVIDENCE_STATUS','LIMITATIONS','DISPLAY_STATUS'];
const row = (H, o) => H.map((h) => o[h] ?? '');
const benchmarks = [row(BH, {
  NAME: 'NVIDIA ENPIRE (pass@8 evaluation)', URL: ENPIRE,
  DESCRIPTION: 'Project evaluation of a learned manipulation policy improved by coding agents through physical trials, with failure-conditioned retries per subtask. See the software profile of NVIDIA ENPIRE.',
  BENCHMARK_ID: 'bm-enpire', CATEGORY: 'Project evaluation on real robots', EVALUATES: 'Agent-improved robot policies on bounded tasks', ENVIRONMENT: 'Real robot',
  TASKS: 'Bounded manipulation tasks with subtasks, as defined by the project', METRICS: 'Success after up to 8 failure-conditioned retries per subtask (pass@8)',
  PROTOCOL: 'pass@8: up to 8 in-context retries per subtask within one long-horizon rollout. It is not first-attempt success and not 8 independent samples.',
  SOURCE_URL: ENPIRE, SOURCE_LOCATOR: 'Learned Manipulation Policy; What pass@8 means', CHECKED_AT: CHECKED, REVIEW_STATUS: 'Primary project page checked; not independently replicated',
  LIMITATIONS: 'Bounded research tasks on an engineered setup with reset, safety, verification and logging. The number of evaluations is not stated in the selected section. Not first-attempt success, production yield or availability.',
  EMBODIMENT: 'Not established in the selected section', CAPABILITY_TAGS: 'manipulation; long-horizon',
  KEY_FINDING: 'A 99% pass@8 counts success after up to 8 retries per subtask, so it is not a first-attempt rate.',
  RESULTS_COVERAGE: 'One pass@8 observation from the project page.',
})];
const pawCount = (id, metric, value, direction) => row(RH, {
  RESULT_ID: id, BENCHMARK_ID: 'bm-paw', BENCHMARK_VERSION: 'PAW-GEN-10-Agentic; agentic robotics article 2026-11-12',
  MODEL: 'Six agents, pooled', MODEL_CONFIGURATION: 'Pooled over six agents; episodes with a recorded verdict', TRACK: 'Final evaluation / Done declarations',
  ENVIRONMENT: 'Real robot', EMBODIMENT: 'Bimanual robot; exact model not stated in the article', TASK_SCOPE: 'Ten bimanual tasks',
  METRIC: metric, VALUE: value, UNIT: 'episodes', DIRECTION: direction, N_EVALS: 3787,
  UNCERTAINTY: 'Not reported for the counts.', TRAINING_DATA: '10 teleoperated demonstrations per task; up to 30 simulation and 10 physical adaptation trials',
  CONDITIONS: 'One cell of the source confusion table of done declarations against recorded verdicts; 3787 of 5400 final evaluation episodes have a recorded verdict.',
  COMPARABILITY_GROUP: `paw-agentic-verdicts-${id.split('-').slice(-2).join('-')}`, RESULT_DATE: '2026-11-12', DATE_MEANING: 'Article publication date; not experiment date',
  SOURCE_URL: PAW_BLOG, SOURCE_LOCATOR: 'Done declarations: confusion table', CHECKED_AT: CHECKED,
  EVIDENCE_STATUS: 'Reported by the Poke and Wiggle authors; Why Humanoid? did not rerun these trials.',
  LIMITATIONS: 'Pooled over six agents; not attributable to any one agent. Counts episodes with a recorded verdict only (3787 of 5400). The direction is formal; counts are not ranked.',
  DISPLAY_STATUS: 'source_reported',
});
const results = [
  pawCount('res-paw-agentic-verdict-done-success', 'Episodes declared done, verdict success', 1691, 'higher'),
  pawCount('res-paw-agentic-verdict-done-failure', 'Episodes declared done, verdict failure', 226, 'lower'),
  pawCount('res-paw-agentic-verdict-failed-success', 'Episodes declared failed, verdict success', 22, 'lower'),
  pawCount('res-paw-agentic-verdict-failed-failure', 'Episodes declared failed, verdict failure', 1848, 'higher'),
  row(RH, {
    RESULT_ID: 'res-enpire-pass-at-8', BENCHMARK_ID: 'bm-enpire', BENCHMARK_VERSION: 'ENPIRE project page; checked 2026-12-08',
    MODEL: 'NVIDIA ENPIRE learned manipulation policy', MODEL_CONFIGURATION: 'Policy improved by coding agents; up to 8 failure-conditioned retries per subtask',
    TRACK: 'Learned Manipulation Policy', ENVIRONMENT: 'Real robot', EMBODIMENT: 'Not established in the selected section', TASK_SCOPE: 'Bounded tasks of the project evaluation',
    METRIC: 'Success after up to 8 failure-conditioned retries per subtask (pass@8)', VALUE: 99, UNIT: '%', DIRECTION: 'higher', N_EVALS: '',
    UNCERTAINTY: 'Not reported in the selected section.', TRAINING_DATA: 'Not established in the selected section.',
    CONDITIONS: 'Up to 8 in-context retries per subtask within one long-horizon rollout; reset, safety, verification and logging provided by the environment module.',
    COMPARABILITY_GROUP: 'enpire-pass-at-8', RESULT_DATE: '', DATE_MEANING: '', SOURCE_URL: ENPIRE, SOURCE_LOCATOR: 'Learned Manipulation Policy; What pass@8 means', CHECKED_AT: CHECKED,
    EVIDENCE_STATUS: 'Reported by the project authors; Why Humanoid? did not rerun these trials.',
    LIMITATIONS: 'Not first-attempt success, not 8 independent samples, not production yield or availability. Number of evaluations not stated.',
    DISPLAY_STATUS: 'source_reported',
  }),
];

// ---- Evaluated configuration tabs -----------------------------------------------------------------------------------
const PH = ['PROTOCOL_ID','BENCHMARK_ID','NAME','VERSION','BENCHMARK_VERSIONS','LINEAGE_PARENT_ID','LINEAGE_RELATION','LINEAGE_NOTE','MEASURES','COMPARISON_FACTORS','SATURATION_STATEMENT','SATURATION_SOURCE_URL','SATURATION_DATE','SOURCE_URL','SOURCE_LOCATOR','SOURCE_PUBLICATION_DATE','CHECKED_AT','LIMITATIONS','STATUS'];
const CH = ['CONFIGURATION_ID','PROTOCOL_ID','LABEL','FACTORS','RESULT_IDS','RUN_DATE','RUN_DATE_PRECISION','RUN_DATE_NOTE','SOURCE_URL','SOURCE_LOCATOR','SOURCE_PUBLICATION_DATE','CHECKED_AT','LIMITATIONS','SUPERSEDES_CONFIGURATION_ID','CORRECTION_REASON','STATUS'];
const OH = ['CONFIGURATION_ID','ROLES','DEPENDENCIES','SOURCE_URL','SOURCE_LOCATOR','CHECKED_AT','LIMITATIONS','STATUS'];
const VH = ['VERIFICATION_ID','PROTOCOL_ID','RESULT_IDS','SCOPE','FIELDS','SOURCE_URL','SOURCE_LOCATOR','CHECKED_AT','LIMITATIONS','STATUS'];
const DH = ['DERIVED_ID','PROTOCOL_ID','VERIFICATION_ID','LABEL','FORMULA','NUMERATOR_RESULT_IDS','DENOMINATOR_RESULT_IDS','PARTITION_RESULT_IDS','POPULATION','POPULATION_SIZE','PARTITION_BASIS','PARTITION_LOCATOR','SOURCE_URL','SOURCE_LOCATOR','CHECKED_AT','LIMITATIONS','STATUS'];

const PAW_VERSIONS = ['PAW-GEN-10-Agentic; export 2026-11-20', 'PAW-GEN-10-Agentic; agentic robotics article 2026-11-12'];
const protocols = [
  row(PH, {
    PROTOCOL_ID: 'bp-paw-agentic', BENCHMARK_ID: 'bm-paw', NAME: 'Poke and Wiggle PAW-GEN-10-Agentic', VERSION: 'Final evaluation published November 2026',
    BENCHMARK_VERSIONS: J(PAW_VERSIONS), LINEAGE_RELATION: 'original',
    LINEAGE_NOTE: 'The agentic evaluation of the PAW-10 task suite by its authors, as reported in the article of 2026-11-12 and the leaderboard export of 2026-11-20 (same six models, overall success and 900 trials each). Grouped as one reported evaluation family; the two dated reports are not shown to contain identical episodes.',
    MEASURES: J([
      { metric: 'Success', kind: 'success_rate', unit: '%', denominator: 'Final evaluation trials per model (900 for the overall placement condition)' },
      { metric: 'Episodes declared done, verdict success', kind: 'count', unit: 'episodes', denominator: '3787 episodes with a recorded verdict, pooled over six agents' },
      { metric: 'Episodes declared done, verdict failure', kind: 'count', unit: 'episodes', denominator: '3787 episodes with a recorded verdict, pooled over six agents' },
      { metric: 'Episodes declared failed, verdict success', kind: 'count', unit: 'episodes', denominator: '3787 episodes with a recorded verdict, pooled over six agents' },
      { metric: 'Episodes declared failed, verdict failure', kind: 'count', unit: 'episodes', denominator: '3787 episodes with a recorded verdict, pooled over six agents' },
    ]),
    COMPARISON_FACTORS: J(['robot_embodiment', 'tools_controller', 'adaptation_practice', 'task_objects']),
    SOURCE_URL: PAW_BLOG, SOURCE_LOCATOR: 'Method; final evaluation; done declarations', SOURCE_PUBLICATION_DATE: '2026-11-12', CHECKED_AT: CHECKED,
    LIMITATIONS: 'Ten bounded bimanual tasks on Franka FR3 arms. Success is rated per episode as the source defines it; first-attempt success is not established. Nothing here transfers to another robot or establishes industrial readiness.',
    STATUS: 'published',
  }),
  row(PH, {
    PROTOCOL_ID: 'bp-enpire', BENCHMARK_ID: 'bm-enpire', NAME: 'NVIDIA ENPIRE pass@8 evaluation', VERSION: 'Project page checked 2026-12-08',
    BENCHMARK_VERSIONS: J(['ENPIRE project page; checked 2026-12-08']), LINEAGE_RELATION: 'original', LINEAGE_NOTE: 'The project evaluation by its authors.',
    MEASURES: J([{ metric: 'Success after up to 8 failure-conditioned retries per subtask (pass@8)', kind: 'success_rate', unit: '%', denominator: 'Not stated' }]),
    COMPARISON_FACTORS: J(['task_objects']),
    SOURCE_URL: ENPIRE, SOURCE_LOCATOR: 'Learned Manipulation Policy; What pass@8 means', CHECKED_AT: CHECKED,
    LIMITATIONS: 'One bounded project evaluation. pass@8 counts success after retries; it is not a first-attempt rate.', STATUS: 'published',
  }),
];

const pawAgents = [
  ['res-paw-agentic-d10-1-1', 'Claude Fable 5.2', 'claude-fable-5-2'],
  ['res-paw-agentic-d10-2-1', 'Gemini 4 Carbon', 'gemini-4-carbon'],
  ['res-paw-agentic-d10-3-1', 'Claude Opus 5.5', 'claude-opus-5-5'],
  ['res-paw-agentic-d10-4-1', 'Gemini 4 Argon', 'gemini-4-argon'],
  ['res-paw-agentic-d10-5-1', 'GPT-6 Astra', 'gpt-6-astra'],
  ['res-paw-agentic-d10-6-1', 'Mistral Large 4', 'mistral-large-4'],
];
const pawFactors = (model) => ({
  robot_embodiment: st('Franka FR3 arms; bimanual tasks included', 'Leaderboard: benchmark description'),
  end_effectors: ne('Not stated per configuration in the selected sections.'),
  sensors: ne('Not stated per configuration in the selected sections.'),
  model_policy: st(model, 'Leaderboard: PAW-GEN-10-Agentic success table'),
  reasoning_settings: ne('Not stated in the selected sections.'),
  harness_runtime: ne('The agent harness of each model is not stated in the selected sections.'),
  tools_controller: st('Robot API, skill library, motion planner and task simulator', 'Article: method'),
  adaptation_practice: st('10 teleoperated demonstrations per task; up to 30 simulation and 10 physical adaptation trials', 'Article: method'),
  time_budget: ne('Not stated in the selected sections.'),
  model_call_budget: ne('Not stated in the selected sections.'),
  task_objects: st('Ten bimanual tasks (e01 to e10), overall placement condition', 'Leaderboard: PAW-GEN-10-Agentic success table'),
});
const configurations = [
  ...pawAgents.map(([rid, model, slug]) => row(CH, {
    CONFIGURATION_ID: `cfg-paw-agentic-${slug}`, PROTOCOL_ID: 'bp-paw-agentic', LABEL: `${model}, agentic code generation`, FACTORS: J(pawFactors(model)), RESULT_IDS: J([rid]),
    RUN_DATE_NOTE: 'The source does not state when the final evaluation trials were run.', SOURCE_URL: PAW_LB, SOURCE_LOCATOR: 'PAW-GEN-10-Agentic: Success table; article method',
    SOURCE_PUBLICATION_DATE: '2026-11-12', CHECKED_AT: CHECKED,
    LIMITATIONS: 'Owns only its overall success result. The pooled done-declaration counts are not attributable to this configuration.', STATUS: 'published',
  })),
  row(CH, {
    CONFIGURATION_ID: 'cfg-enpire-pass-at-8', PROTOCOL_ID: 'bp-enpire', LABEL: 'ENPIRE policy with up to 8 retries per subtask',
    FACTORS: J({
      robot_embodiment: ne('Not established in the selected section.'), end_effectors: ne('Not established in the selected section.'), sensors: ne('Not established in the selected section.'),
      model_policy: st('Learned manipulation policy improved by coding agents', 'Learned Manipulation Policy'), reasoning_settings: ne('Not stated.'),
      harness_runtime: st('ENPIRE environment module with reset, safety, verification and logging', 'Environment module'),
      tools_controller: ne('Not established in the selected section.'), adaptation_practice: st('Policy improved through repeated physical trials and code refinement', 'Overview'),
      time_budget: ne('Not stated.'), model_call_budget: ne('Not stated.'), task_objects: ne('The exact task set of the pass@8 figure is not established in the selected section.'),
    }),
    RESULT_IDS: J(['res-enpire-pass-at-8']), RUN_DATE_NOTE: 'The source does not state when the trials were run.', SOURCE_URL: ENPIRE,
    SOURCE_LOCATOR: 'Overview; Environment module; Learned Manipulation Policy', CHECKED_AT: CHECKED,
    LIMITATIONS: 'See the software profile of NVIDIA ENPIRE (/software/enpire/) for the framework itself; this row records only the evaluated configuration.', STATUS: 'published',
  }),
];

const D = (o) => Object.fromEntries(['runtime_models','compute_placement','frontier_model_at_runtime','network_offline','skills_tools_planner','sensors_calibration','human_setup_supervision_reset','tested_variation'].map((k) => [k, o[k] ?? ne('Not stated in the selected sections.')]));
const pawOps = {
  roles: {
    code_generation: role(yes('The agent writes robot programs against the robot API and skill library', 'Article: method'), unk('Whether code is generated during the evaluated episodes is not stated.')),
    policy_training: role(unk('Not stated.'), unk('Not stated.')),
    online_orchestration: role(unk('Not stated.'), yes('By design, the generated code calls the model at coded decision and recovery points to select what to do next; how often, and in which episodes, is not established', 'Article: Part 1 definition; Findings 4 and 8')),
    action_production: role(unk('Not stated.'), unk('Not stated.')),
  },
  dependencies: D({
    frontier_model_at_runtime: st('The generated code calls the model at coded decision and recovery points; per-episode call counts and occurrence are not established', 'Article: Part 1 definition; Findings 4 and 8'),
    skills_tools_planner: st('Robot API, skill library, motion planner and task simulator', 'Article: method'),
    human_setup_supervision_reset: st('10 teleoperated demonstrations per task before adaptation', 'Article: method'),
    tested_variation: st('Nominal, interpolation and extrapolation placement conditions', 'Leaderboard: Spatial Generalization'),
  }),
};
const enpireOps = {
  roles: {
    code_generation: role(yes('Coding agents refine the policy code between physical trials', 'Overview'), unk('Not stated.')),
    policy_training: role(yes('The policy is improved through repeated physical trials', 'Overview'), unk('Not stated.')),
    online_orchestration: role(unk('Not stated.'), unk('Not stated.')),
    action_production: role(unk('Not stated.'), unk('Not stated.')),
  },
  dependencies: D({
    human_setup_supervision_reset: st('Reset, safety, verification and logging are built by the environment module', 'Environment module'),
    runtime_models: st('Learned manipulation policy', 'Learned Manipulation Policy'),
  }),
};
const rcOps = (inspect) => ({
  roles: {
    code_generation: role(unk('Not stated for the aggregate.'), inspect ? unk('Not stated for the Inspect Robots harness.') : yes('Control tools written by Codex during the attempts', 'Inspect Robots tools vs Codex handwritten tools')),
    policy_training: role(unk('Not stated.'), unk('Not stated.')),
    online_orchestration: role(unk('Not stated.'), yes(inspect ? 'The model acts through Inspect Robots tools and ends each turn with a control action' : 'The model controls the robot through Codex, several movements per turn possible', inspect ? 'Inspect Robots tools vs Codex handwritten tools' : 'Inspect Robots tools vs Codex handwritten tools')),
    action_production: role(unk('Not stated.'), unk('Whether the model output is treated as direct robot actions is not established.')),
  },
  dependencies: D({
    frontier_model_at_runtime: st('GPT-6.2 Astra is called during the evaluated attempts', 'Opening paragraph'),
    skills_tools_planner: st(inspect ? 'Inspect Robots tools including move_to' : 'Control tools written by Codex', 'Inspect Robots tools vs Codex handwritten tools'),
  }),
});
const ops = [
  ...pawAgents.map(([, , slug]) => row(OH, { CONFIGURATION_ID: `cfg-paw-agentic-${slug}`, ROLES: J(pawOps.roles), DEPENDENCIES: J(pawOps.dependencies), SOURCE_URL: PAW_BLOG, SOURCE_LOCATOR: 'Method', CHECKED_AT: CHECKED, LIMITATIONS: 'Roles and dependencies as the article states them for the agentic evaluation; nothing is inferred per model.', STATUS: 'published' })),
  row(OH, { CONFIGURATION_ID: 'cfg-enpire-pass-at-8', ROLES: J(enpireOps.roles), DEPENDENCIES: J(enpireOps.dependencies), SOURCE_URL: ENPIRE, SOURCE_LOCATOR: 'Overview; Environment module', CHECKED_AT: CHECKED, LIMITATIONS: 'Development and runtime roles are separate; a coding agent in development does not establish an agent at runtime.', STATUS: 'published' }),
  row(OH, { CONFIGURATION_ID: 'cfg-rc-t1-astra-codex', ROLES: J(rcOps(false).roles), DEPENDENCIES: J(rcOps(false).dependencies), SOURCE_URL: RC, SOURCE_LOCATOR: 'Opening paragraph; Inspect Robots tools vs Codex handwritten tools', CHECKED_AT: CHECKED, LIMITATIONS: 'Harness comparison, not an isolated tool ablation.', STATUS: 'published' }),
  row(OH, { CONFIGURATION_ID: 'cfg-rc-t1-astra-inspect-robots', ROLES: J(rcOps(true).roles), DEPENDENCIES: J(rcOps(true).dependencies), SOURCE_URL: RC, SOURCE_LOCATOR: 'Opening paragraph; Inspect Robots tools vs Codex handwritten tools', CHECKED_AT: CHECKED, LIMITATIONS: 'Harness comparison, not an isolated tool ablation.', STATUS: 'published' }),
];

const V = (o) => Object.fromEntries(['assessor','signal','criterion','metric_denominator','attempt_policy','retry_budget','time_window','preparation_reset','verdict_quality'].map((k) => [k, o[k] ?? ((k === 'assessor' || k === 'attempt_policy') ? kind(ne('Not stated in the selected sections.'), null) : ne('Not stated in the selected sections.'))]));
const COUNTS = ['res-paw-agentic-verdict-done-success', 'res-paw-agentic-verdict-done-failure', 'res-paw-agentic-verdict-failed-success', 'res-paw-agentic-verdict-failed-failure'];
const methods = [
  row(VH, { VERIFICATION_ID: 'vm-paw-agentic-overall-success', PROTOCOL_ID: 'bp-paw-agentic', RESULT_IDS: J(pawAgents.map(([r]) => r)), SCOPE: 'Overall success of each of the six agents over 900 final evaluation trials',
    FIELDS: J(V({
      assessor: kind(st('People rate every final evaluation trial', 'Article (agentic robotics): Introduction; Finding 11'), 'human'),
      criterion: st('Episode rated Ok or Excellent', 'Leaderboard: metric definitions'),
      metric_denominator: st('Share of 900 final evaluation trials per model, overall placement condition', 'Leaderboard: PAW-GEN-10-Agentic success table'),
      attempt_policy: kind(ne('First-attempt success is not established in the selected sections.'), null),
    })),
    SOURCE_URL: PAW_LB, SOURCE_LOCATOR: 'Metric definitions; Success table; article Introduction and Finding 11', CHECKED_AT: CHECKED, LIMITATIONS: 'Whether retries were allowed, and any retry budget, are not established.', STATUS: 'published' }),
  row(VH, { VERIFICATION_ID: 'vm-paw-agentic-done-verdicts', PROTOCOL_ID: 'bp-paw-agentic', RESULT_IDS: J(COUNTS), SCOPE: 'Done and failed declarations of six agents against recorded verdicts, pooled; 3787 of 5400 final evaluation episodes',
    FIELDS: J(V({
      assessor: kind(st('A teleoperator rates each trial; the agent\'s declaration is compared with that rating', 'Article: Introduction; Finding 3 table'), 'human'),
      signal: st("The agent's own done or failed declaration, compared with the teleoperator rating", 'Article: Finding 3 table'),
      metric_denominator: st('Counts of episodes with a recorded verdict: 3787 of 5400, pooled over six agents', 'Article: done declarations'),
      verdict_quality: st('Of 1917 done declarations, 226 had a failure verdict; of 1870 failed declarations, 22 had a success verdict (pooled)', 'Article: done declarations'),
    })),
    SOURCE_URL: PAW_BLOG, SOURCE_LOCATOR: 'Done declarations: confusion table', CHECKED_AT: CHECKED, LIMITATIONS: 'Pooled over six agents; never a per-agent rate. Episodes without a recorded verdict are outside the population.', STATUS: 'published' }),
  row(VH, { VERIFICATION_ID: 'vm-enpire-pass-at-8', PROTOCOL_ID: 'bp-enpire', RESULT_IDS: J(['res-enpire-pass-at-8']), SCOPE: 'The pass@8 figure of the learned manipulation policy',
    FIELDS: J(V({
      attempt_policy: kind(st('Up to 8 failure-conditioned in-context retries per subtask within one long-horizon rollout', 'What pass@8 means'), 'retries_within_rollout'),
      retry_budget: st('8 per subtask', 'What pass@8 means'),
      preparation_reset: st('Reset, safety, verification and logging provided by the environment module', 'Environment module'),
      metric_denominator: ne('The number of evaluations is not stated in the selected section.'),
    })),
    SOURCE_URL: ENPIRE, SOURCE_LOCATOR: 'What pass@8 means; Environment module', CHECKED_AT: CHECKED, LIMITATIONS: 'Not first-attempt success and not 8 independent samples.', STATUS: 'published' }),
  row(VH, { VERIFICATION_ID: 'vm-rc-t1-mean-score', PROTOCOL_ID: 'bp-robodojo-rc-tier1', RESULT_IDS: J(['res-robodojo-rc-tier1-astra-inspect-20261122-mean', 'res-robodojo-rc-tier1-astra-codex-20261122-mean']), SCOPE: 'Six-task Tier 1 mean scores of the two harnesses, 120 real-world attempts each',
    FIELDS: J(V({ metric_denominator: st('Mean score with partial credit, averaged over 120 real-world attempts per configuration', 'Opening paragraph') })),
    SOURCE_URL: RC, SOURCE_LOCATOR: 'Opening paragraph', CHECKED_AT: CHECKED, LIMITATIONS: 'A mean score with partial credit is never full success. Assessor and attempt policy are not established for the aggregate.', STATUS: 'published' }),
];
const derived = [row(DH, {
  DERIVED_ID: 'dm-paw-agentic-false-done-share', PROTOCOL_ID: 'bp-paw-agentic', VERIFICATION_ID: 'vm-paw-agentic-done-verdicts', LABEL: 'Share of done declarations with a failure verdict (pooled over six agents)', FORMULA: 'share',
  NUMERATOR_RESULT_IDS: J(['res-paw-agentic-verdict-done-failure']), DENOMINATOR_RESULT_IDS: J(['res-paw-agentic-verdict-done-success', 'res-paw-agentic-verdict-done-failure']), PARTITION_RESULT_IDS: J(COUNTS),
  POPULATION: 'Final evaluation episodes with a recorded verdict, pooled over six agents (3787 of 5400)', POPULATION_SIZE: 3787, PARTITION_BASIS: 'source_joint_distribution', PARTITION_LOCATOR: 'Article: done declarations, confusion table',
  SOURCE_URL: PAW_BLOG, SOURCE_LOCATOR: 'Done declarations: confusion table', CHECKED_AT: CHECKED,
  LIMITATIONS: '226 of 1917 done declarations. Not a per-agent rate, not a failure rate of all trials (never 226 of 5400) and not a safety rate.', STATUS: 'published',
})];

const payload = {
  receipt: { task: 'WH-AGENTIC3-20261208', status: 'proposal for native write; not written', note: 'Public content only. Codex confirms or corrects every value and locator against the primary sources at native write and full read-back. Columns of the existing tabs are unchanged.' },
  confirm: [
    'PAW: exact locators in the 12 Nov article for method, final evaluation and the done-declaration table; that 3787 counts episodes with a recorded verdict out of 5400.',
    'PAW: one protocol for the reported evaluation family (article 12 Nov, leaderboard export 20 Nov); identical episodes across the two dated reports are not claimed.',
    'PAW: assessor recorded as human (Introduction; Findings 3 and 11), per Codex review of 9aeb40d; attempt policy and retry budget stay not established.',
    'ENPIRE: the source-stated name of the evaluated policy or model (MODEL), embodiment and task set; locators.',
    'RC: Inspect Robots and Codex role descriptions against the section "Inspect Robots tools vs Codex handwritten tools".',
  ],
  deferred: ['GaP numeric data (explanatory reference only).', 'PAW timing statements (124 to 177 s versus 47 s per successful trial) until their aggregation conditions are recorded.'],
  benchmarks_headers: BH, results_headers: RH, benchmarks, results,
  tabs: {
    'Benchmark Protocols': { append: [PH, ...protocols] },
    'Evaluated Configurations': { append: [CH, ...configurations] },
    'Configuration Operations': [OH, ...ops],
    'Verification Methods': [VH, ...methods],
    'Derived Metrics': [DH, ...derived],
  },
};
writeFileSync(process.argv[2], `${JSON.stringify(payload, null, 1)}\n`);
