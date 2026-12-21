// Industrial Diversification Planner (21 Dec 2026): the shared core in assets/industrial-planner/, which the app and the API
// server both use. No network, no dependencies: node --no-warnings --test tools/test-industrial-planner.mjs
// The first part is the prototype's own reference suite on the Spanish build; the second covers both languages and the
// app files. Synthetic data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import Text from '../assets/industrial-planner/text.js';
import Models from '../assets/industrial-planner/model.js';
import Calcs from '../assets/industrial-planner/calc.js';
import Reports from '../assets/industrial-planner/report.js';
import Examples from '../assets/industrial-planner/examples.js';

const M = Models.es, C = Calcs.es, R = Reports.es, X = Examples.es;
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const DAY = '2026-12-21', NOW = '2026-12-21T10:00:00.000Z';
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e, `${a} is not ${b}`);
const row = (p, id, day = DAY) => C.evaluate(p, day).opportunities.find((r) => r.id === id);
const opp = (p, id) => p.opportunities.find((o) => o.id === id);
const issue = (p, label = 'Entrega') => M.createSnapshot(p, C.evaluate(p, DAY), label, '', NOW);

test('both synthetic plants are complete, marked and valid, with two components each', () => {
  const all = X.all(); assert.equal(all.length, 2);
  for (const p of all) {
    assert.deepEqual(M.validateProject(p), []); assert.equal(p.synthetic, true); assert.equal(p.opportunities.length, 2); assert.match(p.plant.name, /ficticia/);
    for (const o of p.opportunities) {
      for (const f of M.OPP) assert.ok(o[f.id], `${o.id}.${f.id}`);
      assert.ok(o.evidence.some((e) => e.type === 'technical') && o.evidence.some((e) => e.type === 'demand') && o.buyers.length && o.unknowns.length);
      for (const l of ['evidence', 'competitors', 'buyers']) for (const r of o[l]) assert.match(r.source, /sintético/);
      for (const f of M.ECON) if (o.econ[f.id].value !== null) assert.equal(o.econ[f.id].basis, 'illustrative');
    }
    assert.match(R.documentHtml({ project: p, evaluation: C.evaluate(p, DAY), version: null, today: DAY }), /EJEMPLO SINTÉTICO/);
  }
});

test('machining shaft: hand-calculated reference case', () => {
  const e = row(X.machining(), 'mec-eje').economics;
  const unit = (6.5 + 14 / 60 * 42) / 0.96 + 1.8, setups = 32; // 3000 / 0.96 = 3125 pieces, 32 lots of 100
  near(e.unit_cost.value, unit); near(e.margin.value, 38 - unit); assert.equal(e.initial.value, 23000);
  const contribution = 3000 * (38 - unit) - setups * 3 * 42;
  near(e.annual.value, contribution - 6000);
  // Six months of fixed cost only, then a level monthly result.
  near(e.payback.value, 6 + (23000 + 6 * 500) / ((contribution - 6000) / 12));
  near(e.net_horizon.value, contribution * 2.5 - 18000 - 23000);
  near(e.hours_required.value, 3125 * 14 / 60 + 96);
});

test('break-even and minimum price are true thresholds', () => {
  for (const p of X.all()) for (const o of p.opportunities) {
    const e = row(p, o.id).economics; if (e.break_even_invest.status !== 'ok') continue;
    const at = (volume, price) => { const q = M.clone(o); q.econ.volume.value = volume; q.econ.available_hours.value = 1e9; if (price) q.econ.price.value = price; return C.economics(q, []); };
    assert.ok(at(e.break_even.value).annual.value >= -1e-6); assert.ok(at(e.break_even.value - 1).annual.value < 0);
    assert.ok(at(e.break_even_invest.value).net_horizon.value >= -1e-6); assert.ok(at(e.break_even_invest.value - 1).net_horizon.value < 0);
    const q = M.clone(o); q.econ.price.value = e.min_price.value; assert.ok(C.economics(q, []).net_horizon.value >= -1e-6);
    q.econ.price.value = e.min_price.value - 0.001; assert.ok(C.economics(q, []).net_horizon.value < 0);
  }
});

test('break-even search agrees with brute force, including lot steps and no solution', () => {
  for (const [m, s, g, a] of [[5, 40, 10, 100], [2, 30, 19.6, 77], [1, 0, 3, 12], [3, 29, 10, 50], [7, 60, 9.7, 1], [4, 10, 1, 9], [2, 20, 10.5, 10]]) {
    let want = null; for (let v = 1; v <= 5000; v++) if (v * m - Math.ceil(v / g - 1e-9) * s >= a - 1e-9) { want = v; break; }
    assert.equal(C.minVolume(m, s, g, a), want, JSON.stringify([m, s, g, a]));
  }
  assert.equal(C.minVolume(-1, 0, 10, 5), null); assert.equal(C.minVolume(2, 0, 10, 0), 0);
});

test('capacity limits what can be sold, and the maximum fits while one more piece does not', () => {
  const p = X.machining(), o = opp(p, 'mec-alojamiento'), e = row(p, o.id).economics;
  assert.ok(e.capacity.value < o.econ.volume.value); assert.equal(e.annual.sold, e.capacity.value);
  const hours = (v) => { const q = M.clone(o); q.econ.volume.value = v; return C.economics(q, []).hours_required.value; };
  assert.ok(hours(e.capacity.value) <= 700 + 1e-6); assert.ok(hours(e.capacity.value + 1) > 700);
  assert.match(row(p, o.id).assessment.blocks.join(), /horas al año/);
});

test('unknown values stay unknown: no zero, no payback, a list of what is missing and a score interval', () => {
  const p = X.plastics(), r = row(p, 'pla-yema');
  assert.equal(r.economics.payback.status, 'not_estimable'); assert.deepEqual(r.economics.payback.missing, ['price', 'tooling']);
  assert.deepEqual(r.economics.annual.missing, ['price']); assert.equal(r.scores.economics, null); assert.ok(r.score.high > r.score.low);
  assert.equal(r.economics.unit_cost.status, 'ok');
  assert.ok(C.evaluate(p, DAY).actions.some((a) => /Completar los datos económicos de Funda/.test(a.title) && /precio de venta, utillaje/.test(a.reason)));
  const empty = C.economics(M.newOpportunity('x'), [100]);
  for (const k of ['unit_cost', 'margin', 'capacity', 'initial', 'annual', 'break_even', 'payback', 'min_price']) assert.equal(empty[k].status, 'not_estimable', k);
  const o = opp(p, 'pla-yema'); o.econ.price.value = 0; assert.equal(row(p, o.id).economics.margin.status, 'ok', 'an entered zero is a value');
});

test('zero investment and unrecoverable cases are distinct', () => {
  const p = X.machining(), o = opp(p, 'mec-eje'); for (const k of ['capex', 'tooling', 'qualification_cost']) o.econ[k].value = 0;
  assert.equal(row(p, o.id).economics.payback.status, 'no_initial_capital'); assert.equal(row(p, o.id).scores.economics, 4);
  o.econ.price.value = 1; assert.equal(row(p, o.id).economics.payback.status, 'not_reached'); assert.equal(row(p, o.id).scores.economics, 0);
  o.econ.ramp_months.value = 36; assert.equal(row(p, o.id).economics.break_even_invest.status, 'not_reached');
});

test('brief: changing one purchase condition updates calculations, priority and plan, and leaves the issued version intact', () => {
  const p = X.machining(), before = C.evaluate(p, DAY), s = issue(p), frozen = JSON.stringify(s), html = R.documentHtml({ project: s.content.project, evaluation: s.content.evaluation, version: s, today: DAY });
  assert.deepEqual(before.opportunities.map((r) => r.id), ['mec-eje', 'mec-alojamiento']);
  opp(p, 'mec-eje').econ.price.value = 22; // the buyer lowers the price from 38 to 22
  const after = C.evaluate(p, DAY);
  assert.equal(before.opportunities[0].economics.payback.status, 'ok'); assert.equal(after.opportunities.find((r) => r.id === 'mec-eje').economics.payback.status, 'not_reached');
  assert.deepEqual(after.opportunities.map((r) => r.id), ['mec-alojamiento', 'mec-eje']);
  assert.ok(!before.actions.some((a) => a.key === 'mec-eje:terms')); assert.ok(after.actions.some((a) => a.key === 'mec-eje:terms' && /precio desde 25,59/.test(a.reason)));
  assert.equal(JSON.stringify(p.snapshots[0]), frozen); assert.ok(M.verifySnapshot(p.snapshots[0]));
  assert.equal(R.documentHtml({ project: s.content.project, evaluation: s.content.evaluation, version: s, today: '2027-03-01' }), html);
  const c = M.compare(s.content, p, after);
  assert.deepEqual(c.changes, [{ scope: 'Eje estriado para actuador rotativo', field: 'Precio de venta', before: '38', after: '22' }]);
  assert.ok(c.plan.added.some((t) => /Renegociar/.test(t))); assert.equal(c.results.find((r) => r.after.id === 'mec-eje').after.rank, 2);
});

test('brief, plastics: the buyer paying half the mould shortens payback and clears the commitment block', () => {
  const p = X.plastics(), a = row(p, 'pla-guia'); assert.equal(a.assessment.key, 'resolve'); assert.match(a.assessment.blocks.join(), /compromiso/);
  opp(p, 'pla-guia').econ.buyer_tooling.value = 50; const b = row(p, 'pla-guia');
  assert.equal(b.economics.initial.value, 13000); assert.ok(b.economics.payback.value < a.economics.payback.value - 10); assert.equal(b.assessment.key, 'offer');
  const keys = C.evaluate(p, DAY).actions.map((x) => x.key); assert.ok(keys.includes('pla-guia:offer') && !keys.includes('pla-guia:contract'));
});

test('technical proof and demand never mix, and untraceable evidence does not score', () => {
  const p = X.machining(), o = opp(p, 'mec-eje'), base = row(p, o.id).scores;
  o.evidence.push(M.newRow('evidence', { type: 'technical', level: 't4', nature: 'observed', statement: 'Validada', source: 'Acta', date: DAY }));
  let s = row(p, o.id).scores; assert.equal(s.technical, 4); assert.equal(s.demand, base.demand);
  const e = o.evidence[o.evidence.length - 1];
  for (const k of ['source', 'date', 'statement']) { const v = e[k]; e[k] = ''; assert.equal(row(p, o.id).scores.technical, base.technical, k); e[k] = v; }
  e.nature = 'inference'; o.evidence = [e]; assert.equal(row(p, o.id).scores.technical, 1); assert.equal(row(p, o.id).scores.demand, null);
  e.nature = 'hypothesis'; assert.equal(row(p, o.id).scores.technical, 0);
  e.nature = 'observed'; e.stance = 'contradicts'; assert.equal(row(p, o.id).scores.technical, null); assert.match(row(p, o.id).assessment.blocks.join(), /en contra/);
});

test('without a confirmed buyer the tool never recommends an offer, however good the rest looks', () => {
  const p = X.plastics(), o = opp(p, 'pla-guia'); o.econ.price.value = 5; o.evidence = o.evidence.filter((e) => e.type === 'technical');
  assert.equal(row(p, o.id).assessment.key, 'demand');
});

test('ranking follows editable weights, ignores input order, and keeps postponed and discarded cards visible', () => {
  const p = X.machining(), ids = C.evaluate(p, DAY).opportunities.map((r) => r.id); p.opportunities.reverse(); assert.deepEqual(C.evaluate(p, DAY).opportunities.map((r) => r.id), ids);
  for (const k of Object.keys(p.weights)) p.weights[k] = k === 'technical' ? 100 : 0; assert.equal(C.evaluate(p, DAY).opportunities[0].id, 'mec-alojamiento');
  opp(p, 'mec-alojamiento').decision.status = 'discarded'; const ev = C.evaluate(p, DAY), last = ev.opportunities[1];
  assert.equal(last.id, 'mec-alojamiento'); assert.equal(last.rank, null); assert.ok(!ev.actions.some((a) => a.opportunity === 'mec-alojamiento'));
  assert.throws(() => issue(p), /motivo del descarte/); opp(p, 'mec-alojamiento').decision.reason = 'Precio objetivo insuficiente'; issue(p);
  assert.match(R.body({ project: p, evaluation: C.evaluate(p, DAY), version: null, today: DAY }), /Precio objetivo insuficiente/);
  for (const k of Object.keys(p.weights)) p.weights[k] = 0; assert.equal(C.evaluate(p, DAY).opportunities[0].score, null);
});

test('90-day plan: phases, owners, overdue state, manual actions and tracked actions that stop applying', () => {
  const p = X.machining(), a = C.evaluate(p, '2027-02-01').actions, t = a.find((x) => x.key === 'mec-eje:test');
  assert.equal(t.owner, 'Ingeniería de procesos'); assert.equal(t.due, '2027-01-29'); assert.equal(t.phase, '31-60'); assert.equal(t.overdue, true);
  assert.ok(a.filter((x) => /:decide$/.test(x.key)).every((x) => x.due === '2027-03-21' && x.phase === '61-90'));
  p.action_overrides['mec-alojamiento:terms'] = { ...M.emptyRecord(M.OVERRIDE), title: 'Renegociar', owner: 'Compras', status: 'done' };
  assert.equal(C.evaluate(p, DAY).actions.find((x) => x.key === 'mec-alojamiento:terms').status, 'done');
  opp(p, 'mec-alojamiento').econ.price.value = 60; assert.equal(C.evaluate(p, DAY).retired_actions[0].owner, 'Compras');
  p.actions.push({ ...M.emptyRecord(M.ACTION), id: 'act_1', title: 'Visita', due: '2027-06-01' }); assert.deepEqual(M.validateProject(p), []);
  assert.equal(C.evaluate(p, DAY).actions.find((x) => x.key === 'act_1').phase, 'later');
});

test('versions are frozen in memory, numbered and detect any alteration', () => {
  const p = X.plastics(), s = issue(p); assert.throws(() => { s.content.project.plant.name = 'x'; }, TypeError); assert.throws(() => { s.label = 'x'; }, TypeError);
  assert.equal(issue(p).number, 2); const d = JSON.parse(M.exportJson(p, NOW)); d.project.snapshots[0].content.project.opportunities[0].econ.price.value = 9;
  assert.match(M.parseImport(JSON.stringify(d)).errors.join(), /huella no coincide/);
});

test('save, export and reopen keep every value and version; a copy is independent', () => {
  for (const p of X.all()) {
    issue(p); p.tracking.push({ ...M.emptyRecord(M.TRACK), id: 'trk_1', date: DAY, minutes: 45, note: 'Ficha' });
    const r = M.parseImport(M.exportJson(p, NOW)); assert.deepEqual(r.errors, []); assert.deepEqual(r.project, p); assert.deepEqual(C.evaluate(r.project, DAY), C.evaluate(p, DAY)); assert.ok(Object.isFrozen(r.project.snapshots[0].content));
    const c = M.copyProject(p, NOW); assert.notEqual(c.id, p.id); assert.equal(c.synthetic, true); c.opportunities[0].title = 'Otra'; assert.notEqual(p.opportunities[0].title, 'Otra'); assert.deepEqual(M.validateProject(c), []);
  }
});

test('import refuses damaged, unknown, unsafe and out-of-range content', () => {
  const bad = (f) => { const p = X.machining(); f(p); return M.parseImport(JSON.stringify(p)).errors.length; };
  assert.ok(M.parseImport('{').errors.length); assert.ok(M.parseImport('[]').errors.length); assert.ok(M.parseImport('null').errors.length); assert.ok(M.parseImport('{"project":{}}').errors.length);
  assert.ok(bad((p) => { p.schema_version = 'x/2'; })); assert.ok(bad((p) => { p.extra = 1; })); assert.ok(bad((p) => { p.opportunities[0].econ.yield.value = 0; })); assert.ok(bad((p) => { p.opportunities[0].econ.price.value = -1; })); assert.ok(bad((p) => { p.opportunities[0].econ.price.value = '38'; }));
  assert.ok(bad((p) => { p.opportunities[0].competitors[0].url = 'javascript:alert(1)'; })); assert.ok(bad((p) => { p.opportunities[0].evidence[0].level = 'd4'; })); assert.ok(bad((p) => { p.opportunities[1].id = p.opportunities[0].id; })); assert.ok(bad((p) => { p.plan_start = '2026-02-30'; })); assert.ok(bad((p) => { delete p.opportunities[0].econ; })); assert.ok(bad((p) => { p.opportunities = [null]; })); assert.ok(bad((p) => { p.weights.demand = null; }));
  assert.ok(M.parseImport(JSON.stringify(X.machining()).replace('"synthetic":true', '"synthetic":true,"__proto__":{"a":1}')).errors.length);
});

test('project text is escaped in the report and spreadsheet cells cannot start a formula', () => {
  const p = X.machining(); p.plant.name = '<img src=x onerror=alert(1)>'; p.opportunities[0].title = '"><script>x</script>'; p.currency = 'EUR';
  const h = R.documentHtml({ project: p, evaluation: C.evaluate(p, DAY), version: null, today: DAY }); assert.ok(!/<script|<img/.test(h));
  assert.equal(M.csvCell('=1+1'), '"\'=1+1"'); assert.equal(M.csvCell('a"b'), '"a""b"');
});

test('Spanish number entry', () => {
  for (const [t, v] of [['12,5', 12.5], ['1.250', 1250], ['1.234,56', 1234.56], ['0.125', 0.125], ['12.5', 12.5], ['', null], ['60000', 60000], ['0,09', 0.09]]) assert.equal(M.parseNumber(t).value, v, t);
  for (const t of ['abc', '1,2,3', '12,', '1e5', '1.23,4']) assert.ok(M.parseNumber(t).error, t);
});

test('reports are complete Spanish documents without leaked placeholders', () => {
  for (const p of X.all()) { const h = R.documentHtml({ project: p, evaluation: C.evaluate(p, DAY), version: null, today: DAY });
    assert.match(h, /<html lang="es">/); assert.doesNotMatch(h, /undefined|NaN|\[object|Infinity|—/);
    for (const t of ['Decisión', 'La planta', 'Pruebas de fabricación', 'Evidencia de demanda', 'Competidores', 'Compradores posibles', 'Coste por volumen', 'Incógnitas', 'Siguiente prueba', 'Plan de 90 días', 'Método']) assert.ok(h.includes(t), t); }
});

test('digest matches Node crypto', () => {
  for (const s of ['', 'ñ€😀', 'a'.repeat(55), 'a'.repeat(56), 'a'.repeat(64), 'b'.repeat(5000)]) assert.equal(M.sha256(s), createHash('sha256').update(s).digest('hex'));
});

// ---- Both languages ----
const LANGS = ['en', 'es'];
const FILES = ['text', 'model', 'calc', 'fonts', 'report', 'examples', 'app'].map((f) => `assets/industrial-planner/${f}.js`);

test('every text has an English version with the same placeholders, and none is left untranslated', () => {
  const marks = (t) => (t.match(/\{\d\}/g) ?? []).sort().join();
  for (const [es, en] of Object.entries(Text.EN)) { assert.equal(marks(es), marks(en), es); assert.ok(en.trim(), es); }
  // Texts passed literally to the translator, in the core and in the app.
  for (const f of FILES.slice(1)) for (const m of read(f).matchAll(/\bL\('((?:[^'\\]|\\.)+)'/g)) assert.ok(Object.hasOwn(Text.EN, m[1]), `${f}: ${m[1]}`);
  for (const p of Examples.en.all()) {
    const empty = Models.en.clone(p); empty.opportunities.push(Models.en.newOpportunity('Blank'));
    for (const q of [p, empty]) { Reports.en.documentHtml({ project: q, evaluation: Calcs.en.evaluate(q, DAY), version: null, today: DAY }); Reports.en.planCsv(q, Calcs.en.evaluate(q, DAY)); Reports.en.prioritiesCsv(q, Calcs.en.evaluate(q, DAY)); }
  }
  assert.deepEqual(Object.keys(Text.en.missing), []);
});

test('English reports are complete and carry no Spanish', () => {
  for (const p of Examples.en.all()) {
    const h = Reports.en.documentHtml({ project: p, evaluation: Calcs.en.evaluate(p, DAY), version: null, today: DAY });
    assert.match(h, /<html lang="en">/); assert.match(h, /SYNTHETIC EXAMPLE/); assert.doesNotMatch(h, /undefined|NaN|\[object|Infinity|—/);
    const words = h.replace(/<style[\s\S]*?<\/style>/, '').replace(/<[^>]+>/g, ' ');
    assert.doesNotMatch(words, /[áéíóúñ¿¡]|\b(sin|pieza|planta|coste|prueba|fecha|para|con)\b/i);
  }
});

test('the language changes words, never figures, order, advice or the plan', () => {
  const only = (ev) => ev.opportunities.map((r) => [r.id, r.rank, r.score, r.scores, r.assessment.key, r.assessment.block_keys, r.economics.payback.value ?? null, r.economics.min_price.value ?? null, r.economics.missing]);
  for (const k of ['machining', 'plastics']) {
    const p = Examples.es[k](), a = Calcs.en.evaluate(p, DAY), b = Calcs.es.evaluate(p, DAY);
    assert.deepEqual(only(a), only(b)); assert.deepEqual(a.actions.map((x) => [x.key, x.due, x.phase]), b.actions.map((x) => [x.key, x.due, x.phase]));
    assert.deepEqual(only(Calcs.en.evaluate(Examples.en[k](), DAY)), only(a));
    assert.deepEqual(Models.en.validateProject(p), []);
  }
});

test('a version keeps the language it was issued in; one without a language is Spanish', () => {
  const p = Examples.en.machining(), v = Models.en.createSnapshot(p, Calcs.en.evaluate(p, DAY), 'x', '', NOW);
  assert.equal(Reports.languageOf(v), 'en'); assert.ok(Models.es.verifySnapshot(v));
  assert.equal(Reports.languageOf({ content: { evaluation: {} } }), 'es');
});

test('English number entry refuses a decimal comma instead of guessing', () => {
  const E = Models.en;
  for (const [t, v] of [['12.5', 12.5], ['1,250', 1250], ['1,234.56', 1234.56], ['0.125', 0.125], ['', null], ['60000', 60000]]) assert.equal(E.parseNumber(t).value, v, t);
  for (const t of ['12,5', '1.234,56', 'abc', '1,2,3', '1e5']) assert.ok(E.parseNumber(t).error, t);
});

// ---- The report ----
const visible = (h) => h.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ');
const html = (l, p, version = null, evaluation = Calcs[l].evaluate(p, DAY)) => Reports[l].documentHtml({ project: p, evaluation, version, today: DAY });

test('a project or version from before the report fields stays valid, with the same digest, and still renders', () => {
  for (const l of LANGS) {
    const p = Examples[l].machining();
    for (const o of p.opportunities) { delete o.analysis; for (const b of o.buyers) delete b.country; }
    assert.deepEqual(Models[l].validateProject(p), []);
    const ev = Calcs[l].evaluate(p, DAY); for (const r of ev.opportunities) delete r.sensitivity; // as stored before 21 Dec 2026
    const v = Models[l].createSnapshot(p, ev, 'old', '', NOW), digest = v.sha256, h = html(l, v.content.project, v, v.content.evaluation);
    assert.equal(Object.hasOwn(v.content.project, 'report'), false); assert.equal(v.sha256, digest); assert.ok(Models[l].verifySnapshot(v));
    assert.match(h, l === 'es' ? /No se recalcula/ : /It is not recalculated/); assert.doesNotMatch(visible(h), /undefined|NaN/);
    assert.match(h, l === 'es' ? /País sin indicar/ : /Country not recorded/);
    const now = Models[l].clone(p); for (const o of now.opportunities) { o.analysis = ''; for (const b of o.buyers) b.country = ''; } now.report = Models[l].emptyRecord(Models[l].REPORT);
    assert.deepEqual(Models[l].compare(v.content, now, Calcs[l].evaluate(now, DAY)).changes, [], 'a blank new field is not a change');
  }
});

test('author texts are optional, validated, escaped and kept by a version', () => {
  const p = Examples.en.machining(); p.report = { summary: 'Start with <b>the shaft</b>.' };
  assert.deepEqual(Models.en.validateProject(p), []);
  const v = Models.en.createSnapshot(p, Calcs.en.evaluate(p, DAY), '', '', NOW); p.report.summary = 'Changed';
  const h = html('en', v.content.project, v, v.content.evaluation); assert.match(h, /Start with &lt;b&gt;the shaft/); assert.doesNotMatch(h, /Changed/);
  p.report.claim = 'x'; assert.ok(Models.en.validateProject(p).length); p.report = null; assert.ok(Models.en.validateProject(p).length);
});

test('sensitivity is the calculation itself with one input changed, and null when the base is unknown', () => {
  const p = X.machining(), o = opp(p, 'mec-eje'), s = row(p, 'mec-eje').sensitivity, q = M.clone(o);
  assert.equal(s.base, row(p, 'mec-eje').economics.net_horizon.value);
  q.econ.price.value *= 0.9; near(s.drivers.find((d) => d.key === 'price').down.net, C.economics(q, []).net_horizon.value);
  q.econ.volume.value *= 0.8; q.econ.cycle.value *= 1.2; near(s.combined.result.net, C.economics(q, []).net_horizon.value, 1e-4);
  assert.equal(row(X.plastics(), 'pla-yema').sensitivity, null);
});

test('the report keeps evidence apart from the scenario, and names no contact as a customer', () => {
  const p = X.plastics(); p.opportunities[0].buyers[0].status = 'possible'; const h = html('es', p), at = (t) => h.indexOf(`<h2>${t}</h2>`);
  assert.ok(at('Decisión') > 0 && at('Decisión') < at('Comparación de piezas') && at('Mercado y competencia') < at('Escenario económico') && at('Escenario económico') < at('Fuentes y método'));
  const memo = visible(h.slice(at('Decisión'), at('La planta'))); assert.doesNotMatch(memo, /EUR/); assert.match(memo, /Según el escenario económico: La inversión se recupera/);
  assert.match(h, /0 de \d+ datos económicos están medidos o presupuestados/); assert.match(h, /Ninguna de estas empresas consta como cliente/);
});

test('sources are numbered once, linked only over https, and the file needs no network', () => {
  const p = X.machining(), url = 'https://example.com/a?b=1&c=2';
  for (const o of p.opportunities) { o.evidence[0].url = url; o.evidence[0].source = 'Doc'; }
  const h = html('es', p), list = h.slice(h.indexOf('<ol class="src">'));
  assert.equal(list.split('>https://example.com/a?b=1&amp;c=2<').length, 2); assert.ok(h.includes('class="cite" href="https://example.com/a?b=1&amp;c=2"'));
  assert.ok(!/\ssrc=|@import|url\((?!data:font)/.test(h)); assert.ok([...h.matchAll(/href="([^"]*)/g)].every((m) => m[1].startsWith('https://')));
});

test('every printed page has the same margins', () => {
  assert.equal(Reports.en.CSS.match(/@page[^@]*?margin:/g).length, 1); assert.doesNotMatch(Reports.en.CSS, /@page idpcover\{margin/);
});

test('extreme plans still give a complete report: nothing entered, thirty cards, a loss, long names', () => {
  for (const l of LANGS) {
    const E = Models[l], p = E.newProject('N'.repeat(300), NOW); assert.doesNotMatch(visible(html(l, p)), /undefined|NaN|Infinity/);
    for (let i = 0; i < 30; i += 1) { const o = E.clone(Examples[l].machining().opportunities[i % 2]); o.id = `c_${i}`; o.econ.price.value = i; o.econ.ramp_months.value = i * 2; p.opportunities.push(o); }
    assert.doesNotMatch(visible(html(l, p)), /undefined|NaN|Infinity/);
  }
});

// ---- The app ----
test('the app loads the current files: the version in premium.js is the hash of their content', () => {
  const h = createHash('sha256');
  for (const f of ['assets/economics-core.js', ...FILES, 'assets/industrial-planner/app.css']) h.update(readFileSync(new URL(`../${f}`, import.meta.url)));
  const v = h.digest('hex').slice(0, 12);
  for (const f of ['server/public/premium.js', 'app/premium.js']) assert.equal(/const IDP_V = '([^']*)'/.exec(read(f))?.[1], v, `${f}: set IDP_V to ${v}`);
});

test('the workspace keeps plans out of the browser store and sends requests only through the app', () => {
  const app = read('assets/industrial-planner/app.js');
  assert.doesNotMatch(app, /\bfetch\(|XMLHttpRequest|WebSocket|sessionStorage|indexedDB|\beval\(/);
  assert.deepEqual([...app.matchAll(/localStorage\.(\w+)\(([^,)]+)/g)].map((m) => [m[1], m[2]]), [['getItem', 'LANG_KEY'], ['setItem', 'LANG_KEY']]);
  assert.doesNotMatch(read('assets/industrial-planner/app.css'), /@import|url\(/);
});
