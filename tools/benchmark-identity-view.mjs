// Evidence grades and model identity on /benchmarks/ (Javier, 10 Dec 2026): static, readable without JavaScript,
// placed above the existing Atlas views. Built only from data/benchmarks/identity.json and the public Atlas snapshot.
// A grade says who ran and reported a result; it is never a score of the model, and nothing here ranks models.

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => Number(n).toLocaleString('en-GB');
const ROLE_LABELS = {
  method_authors: 'Authors of an evaluated method',
  leaderboard_submissions: 'Teams entering their own models',
  benchmark_authors: 'Benchmark authors',
  central_evaluator: 'Central evaluator',
  independent_replication: 'Independent replication',
  not_reviewed: 'Not reviewed yet',
};
const ADAPTATION_LABELS = { api_model: 'API model', fine_tuned: 'Fine-tuned', trained_per_benchmark: 'Trained for this benchmark', zero_shot: 'Zero-shot', not_stated: 'Not stated' };
const gradeKey = (g) => g ?? 'none';

export function identityModel(identity, atlas) {
  const benchName = new Map(atlas.benchmarks.map((b) => [b.id, b.name]));
  const byCheckpoint = Map.groupBy(identity.results.filter((r) => r.checkpoint_id), (r) => r.checkpoint_id);
  const byReporter = Map.groupBy(identity.results, (r) => r.reporter_id);
  const resultBench = new Map(atlas.results.map((r) => [r.id, r.benchmark_id]));
  const ckById = new Map(identity.checkpoints.map((c) => [c.id, c]));
  const famById = new Map(identity.families.map((f) => [f.id, f]));
  const models = identity.models.map((m) => {
    const cks = identity.checkpoints.filter((c) => c.model_id === m.id).map((c) => {
      const rows = byCheckpoint.get(c.id) ?? [];
      const benches = [...new Set(rows.map((r) => resultBench.get(r.id)))];
      const grades = Object.groupBy(rows, (r) => gradeKey(r.grade));
      return { ...c, results: rows.length, benchmarks: benches, grades: Object.fromEntries(Object.entries(grades).map(([k, v]) => [k, v.length])) };
    });
    const benchmarks = [...new Set(cks.flatMap((c) => c.benchmarks))];
    return { ...m, family: famById.get(m.family_id), checkpoints: cks, benchmarks, results: cks.reduce((s, c) => s + c.results, 0) };
  }).sort((a, b) => b.benchmarks.length - a.benchmarks.length || b.results - a.results || a.name.localeCompare(b.name));
  const reporters = identity.reporters.map((r) => {
    const rows = byReporter.get(r.id) ?? [];
    return { ...r, benchmark: benchName.get(r.benchmark_id) ?? r.benchmark_id, results: rows.length, grade: rows[0]?.grade ?? null, graded: Object.groupBy(rows, (x) => gradeKey(x.grade)) };
  });
  return { identity, models, reporters, benchName, ckById };
}

function gradeBar(counts, total) {
  const segs = [['E1', 'g1'], ['E2', 'g2'], ['E3', 'g3'], ['E4', 'g4'], ['E5', 'g5'], ['not_graded', 'g0']]
    .filter(([k]) => counts[k] > 0)
    .map(([k, cls]) => `<span class="idg-seg ${cls}" style="flex-grow:${counts[k]}" title="${k === 'not_graded' ? 'Not graded' : k}: ${fmt(counts[k])} results"></span>`).join('');
  return `<div class="idg-bar" role="img" aria-label="Results by evidence grade, out of ${fmt(total)}">${segs}</div>`;
}

export function renderIdentitySection(identity, atlas) {
  const m = identityModel(identity, atlas);
  const n = identity.counts;
  const g = n.by_grade;
  const gradeRows = identity.grades.map((x) => {
    const k = x.id ?? 'not_graded';
    return `<tr><th scope="row"><span class="idg-chip ${x.id ? `g${x.id.slice(1)}` : 'g0'}">${esc(x.id ?? 'NG')}</span> ${esc(x.label)}</th><td>${esc(x.definition)}</td><td class="num">${fmt(g[k] ?? 0)}</td></tr>`;
  }).join('');
  const multi = m.models.filter((x) => x.benchmarks.length >= 2);
  const modelRows = m.models.map((x) => {
    const cks = x.checkpoints.map((c) => {
      const names = c.aliases.map((a) => `<li><span class="idg-src">${esc(m.benchName.get(a.benchmark_id) ?? a.benchmark_id)}</span> <code>${esc(a.model)}</code></li>`).join('');
      const grades = Object.entries(c.grades).sort().map(([k, v]) => `<span class="idg-chip ${k === 'none' ? 'g0' : `g${k.slice(1)}`}" title="${fmt(v)} results">${esc(k === 'none' ? 'NG' : k)} ${fmt(v)}</span>`).join(' ');
      return `<li class="idg-ck"><b>${esc(c.label)}</b> <small>${esc(ADAPTATION_LABELS[c.adaptation] ?? c.adaptation)} · ${fmt(c.results)} results</small> ${grades}<ul class="idg-names">${names}</ul></li>`;
    }).join('');
    return `<details class="idg-model" id="model-${esc(x.id)}"><summary><span class="idg-mname">${esc(x.name)}</span><span class="idg-fam">${esc(x.family?.name ?? '')}</span><span class="idg-meta">${x.benchmarks.length} benchmark${x.benchmarks.length === 1 ? '' : 's'} · ${x.checkpoints.length} checkpoint${x.checkpoints.length === 1 ? '' : 's'} · ${fmt(x.results)} results</span></summary><ul class="idg-cks">${cks}</ul></details>`;
  }).join('');
  const repRows = m.reporters.slice().sort((a, b) => a.benchmark.localeCompare(b.benchmark) || a.id.localeCompare(b.id)).map((r) => {
    const indep = r.role !== 'central_evaluator' ? '' : r.conflict_of_interest === false ? 'No model of its own' : r.conflict_of_interest === true ? 'Has an interest' : 'Not reviewed';
    const gradeCells = Object.entries(r.graded).sort().map(([k, v]) => `<span class="idg-chip ${k === 'none' ? 'g0' : `g${k.slice(1)}`}">${esc(k === 'none' ? 'NG' : k)} ${fmt(v.length)}</span>`).join(' ');
    return `<tr><td><a href="#${esc(r.benchmark_id)}">${esc(r.benchmark)}</a></td><td>${esc(r.evaluator)}</td><td>${esc(ROLE_LABELS[r.role] ?? r.role)}${indep ? `<br><small>${esc(indep)}</small>` : ''}</td><td>${gradeCells}</td><td class="idg-basis">${esc(r.basis)}</td></tr>`;
  }).join('');
  return `<section class="atlas-sec idg" id="evidence-grades" aria-labelledby="idg-h">
<div class="sec-h"><h2 id="idg-h">Evidence grades and model identity</h2>
<p>Who ran and reported each result, and which results are about the same model. A grade describes how a result was produced and published; it is not a score of the model and does not rank results. Model names are mapped only where a source identifies the checkpoint; every other name stays unresolved.</p></div>
<dl class="idg-counts">
<div><dt>Results with a reviewed reporter</dt><dd>${fmt(n.results - g.not_graded)} / ${fmt(n.results)}</dd></div>
<div><dt>Results linked to a checkpoint</dt><dd>${fmt(n.results_resolved)} / ${fmt(n.results)}</dd></div>
<div><dt>Models seen in two or more benchmarks</dt><dd>${multi.length}</dd></div>
<div><dt>Independent replications</dt><dd>${fmt(g.E5)}</dd></div>
</dl>
<h3 class="idg-sub">Results by evidence grade</h3>
${gradeBar(g, n.results)}
<table class="idg-grades"><thead><tr><th scope="col">Grade</th><th scope="col">Meaning</th><th scope="col" class="num">Results</th></tr></thead><tbody>${gradeRows}</tbody></table>
<h3 class="idg-sub">One model, many names</h3>
<p class="idg-note">The same weights appear under different names in different sources, and one name can hide different fine-tunes. Each model below lists its checkpoints and the exact name each source uses. Different checkpoints of one model are not interchangeable results.</p>
<div class="idg-models">${modelRows}</div>
<details class="idg-reporters"><summary>Who reported each source (${m.reporters.length} sources)</summary>
<div class="idg-scroll"><table><thead><tr><th scope="col">Benchmark</th><th scope="col">Evaluator</th><th scope="col">Role</th><th scope="col">Grades</th><th scope="col">Basis</th></tr></thead><tbody>${repRows}</tbody></table></div></details>
<p class="prov">Registry status: ${esc(identity.review.status === 'reviewed' ? 'reviewed' : 'proposed, under review')} (${esc(identity.review.reviewed_at)}). ${fmt(identity.unresolved_names.length)} model names are not yet linked to a checkpoint. Open data: <a href="/data/benchmarks/identity.json">identity.json</a>.</p>
</section>`;
}
