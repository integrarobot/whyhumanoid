// Spanish request journey of the industrial diversification package (Javier, 17 Dec 2026): sign-in email, form,
// validation, submission and review emails in Spanish, continued on the Spanish request page. The English form and
// earlier requests keep their definition (planner-sector.test.js hashes the English bodies).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setupLegacyDiagnostic as setup, signIn, operatorSignIn, fromSite } from './helpers.js';
import { intakeQuestionnaireFor } from '../src/orders/questionnaire.js';
import { INTAKE_VERSION_DV_ES } from '../src/orders/intake-es.js';
import { setDiversificationPaymentOpenForTests } from '../src/orders/services.js';

const DV = 'component-manufacturing-study';
const PAGE = '/es/diversificacion-industrial/solicitud/';
const answers = () => ({
  company_name: 'Mecanizados Ejemplo, S. L.', website: 'https://example.com', country: 'España', site: 'Planta de Toledo',
  respondent: 'Responsable técnico', reviewers: 'Dirección técnica revisa; gerencia decide el presupuesto.',
  products: 'Ejes y carcasas para automoción y maquinaria.', capabilities: 'Torneado CNC, rectificado; tolerancias medidas en ejes.',
  outsourcing_quality: 'Subcontratamos tratamiento térmico. ISO 9001.', objective: 'Reducir dependencia de automoción.',
  investment: 'Una prueba pequeña con una persona a media jornada.', information_use: 'Solo datos públicos y estas respuestas.',
  report_language: 'es', acknowledgement: true,
});
async function spanishRequest(ctx, email = 'empresa@example.com') {
  const buyer = await signIn(ctx, email);
  const made = await ctx.call('POST', '/v1/reports/requests', { token: buyer.session, body: { service: DV, lang: 'es' } });
  assert.equal(made.status, 200);
  return { ...buyer, request: (await made.json()).request };
}

test('sign-in from the Spanish page: Spanish email that returns to the Spanish request page', async () => {
  const ctx = await setup();
  assert.equal((await ctx.call('POST', '/v1/auth/magic-link', { body: { email: 'empresa@example.com', return_to: 'diversificacion-es' }, headers: fromSite })).status, 202);
  const mail = ctx.mailer.outbox.at(-1);
  assert.equal(mail.subject, 'Tu enlace de acceso a Why Humanoid?');
  assert.match(mail.text, new RegExp(`https://[^\\s]+${PAGE.replace(/\//g, '\\/')}#login=\\S+`));
  assert.match(mail.text, /caduca en 15 minutos/);
  await ctx.call('POST', '/v1/auth/magic-link', { body: { email: 'other@example.com' }, headers: fromSite });
  assert.equal(ctx.mailer.outbox.at(-1).subject, 'Your Why Humanoid? sign-in link', 'other sign-ins unchanged');
});

test('the Spanish form is served by lang or version; the English one stays the default', async () => {
  const ctx = await setup();
  const es = await (await ctx.call('GET', `/v1/reports/questionnaire/${DV}?intake=1&lang=es`)).json();
  assert.equal(es.version, INTAKE_VERSION_DV_ES);
  assert.equal(es.lang, 'es');
  assert.match(es.intro, /acordar el alcance antes de contratar/);
  assert.ok(es.fields.every((f) => !/[A-Z][a-z]+ [a-z]+ (your|the) /.test(f.label)));
  assert.deepEqual(es.fields.find((f) => f.id === 'report_language').options, [['es', 'Español'], ['en', 'Inglés']]);
  const byVersion = await (await ctx.call('GET', `/v1/reports/questionnaire/${DV}?intake=1&version=${INTAKE_VERSION_DV_ES}`)).json();
  assert.deepEqual(byVersion, es);
  const en = await (await ctx.call('GET', `/v1/reports/questionnaire/${DV}?intake=1&version=nonsense`)).json();
  assert.notEqual(en.version, INTAKE_VERSION_DV_ES);
  assert.equal(intakeQuestionnaireFor('humanoid-adoption-assessment', INTAKE_VERSION_DV_ES), null, 'only diversification has a Spanish form');
});

test('Spanish request: version kept, Spanish validation, Spanish emails to customer and operator, no charge', async () => {
  const ctx = await setup();
  const { session, request } = await spanishRequest(ctx);
  assert.equal(request.form_version, INTAKE_VERSION_DV_ES);
  const bad = await (await ctx.call('POST', `/v1/reports/requests/${request.id}/draft`, { token: session, body: { answers: { report_language: 'fr' } } })).json();
  assert.equal(bad.saved, false);
  assert.equal((await (await ctx.call('POST', `/v1/reports/requests/${request.id}/draft`, { token: session, body: { answers: { company_name: 'Mecanizados Ejemplo' } } })).json()).saved, true);
  const incomplete = await (await ctx.call('POST', `/v1/reports/requests/${request.id}/submit`, { token: session, body: { answers: { company_name: 'x' } } })).json();
  assert.equal(incomplete.submitted, false);
  assert.ok(incomplete.problems.some((p) => p.field === 'capabilities'));
  const done = await (await ctx.call('POST', `/v1/reports/requests/${request.id}/submit`, { token: session, body: { answers: answers() } })).json();
  assert.equal(done.submitted, true);
  assert.equal(done.request.form_version, INTAKE_VERSION_DV_ES, 'the submitted revision keeps the Spanish version');
  const row = await ctx.db.prepare('SELECT form_version FROM report_request_revisions WHERE request_id=? AND revision=1').bind(request.id).first();
  assert.equal(row.form_version, INTAKE_VERSION_DV_ES);
  const customer = ctx.mailer.outbox.find((m) => m.to === 'empresa@example.com' && m.subject.startsWith('Información recibida'));
  assert.ok(customer, 'Spanish confirmation to the customer');
  assert.match(customer.text, /no supone ningún cobro/);
  assert.ok(customer.text.includes(`${PAGE}#solicitud=${request.id}`));
  assert.doesNotMatch(customer.text, /Mecanizados Ejemplo|app\/#requests/, 'answers are not quoted to the customer; no English app link');
  const operator = ctx.mailer.outbox.find((m) => m.subject.includes(request.id) && m.subject.startsWith('[Why Humanoid?] Información para revisar'));
  assert.ok(operator);
  assert.match(operator.text, /¿Qué procesos, máquinas, materiales y medios de medida tenéis\?:\nTorneado CNC/);
  assert.match(operator.text, /Idioma del informe:\nEspañol/);
  assert.match(operator.text, /He revisado esta información.*:\nSí/);
  assert.equal(ctx.reportSessions.size, 0);
});

test('Spanish review emails; approval stays closed by the payment gate, and in Spanish once opened', async () => {
  const ctx = await setup();
  const { session, request } = await spanishRequest(ctx);
  await ctx.call('POST', `/v1/reports/requests/${request.id}/submit`, { token: session, body: { answers: answers() } });
  const operator = (await operatorSignIn(ctx)).session;
  const more = await ctx.call('POST', `/v1/ops/requests/${request.id}/review`, { token: operator, body: { action: 'needs_information', revision: 1, note: 'Indicad los tamaños de lote.' } });
  assert.equal(more.status, 200);
  const ask = ctx.mailer.outbox.find((m) => m.subject.startsWith('Necesitamos más información'));
  assert.ok(ask);
  assert.match(ask.text, /Indicad los tamaños de lote\./);
  assert.ok(ask.text.includes(`${PAGE}#solicitud=${request.id}`));
  await ctx.call('POST', `/v1/reports/requests/${request.id}/submit`, { token: session, body: { answers: answers() } });
  const closed = await ctx.call('POST', `/v1/ops/requests/${request.id}/review`, { token: operator, body: { action: 'approve', revision: 2, sufficient: true } });
  assert.equal(closed.status, 503);
  assert.ok(!ctx.mailer.outbox.some((m) => /Enlace de pago|Payment link/.test(m.subject)));
  setDiversificationPaymentOpenForTests(true);
  try {
    const ok = await ctx.call('POST', `/v1/ops/requests/${request.id}/review`, { token: operator, body: { action: 'approve', revision: 2, sufficient: true } });
    assert.equal(ok.status, 200);
    const pay = ctx.mailer.outbox.find((m) => m.subject.startsWith('Enlace de pago disponible'));
    assert.match(pay.text, /pagar 1\.000 € \+ impuestos aplicables\./);
    assert.match(pay.text, /en un plazo de 7 días desde la confirmación del pago/);
  } finally { setDiversificationPaymentOpenForTests(false); }
});

test('an untouched English draft becomes Spanish from the Spanish page; one with answers keeps its form; other services stay English', async () => {
  const ctx = await setup();
  const buyer = await signIn(ctx, 'empresa@example.com');
  const en = await (await ctx.call('POST', '/v1/reports/requests', { token: buyer.session, body: { service: DV } })).json();
  assert.notEqual(en.request.form_version, INTAKE_VERSION_DV_ES);
  const es = await (await ctx.call('POST', '/v1/reports/requests', { token: buyer.session, body: { service: DV, lang: 'es' } })).json();
  assert.equal(es.request.id, en.request.id);
  assert.equal(es.request.form_version, INTAKE_VERSION_DV_ES);
  const other = await signIn(ctx, 'otra@example.com');
  const started = await (await ctx.call('POST', '/v1/reports/requests', { token: other.session, body: { service: DV } })).json();
  await ctx.call('POST', `/v1/reports/requests/${started.request.id}/draft`, { token: other.session, body: { answers: { company_name: 'Draft in English' } } });
  const kept = await (await ctx.call('POST', '/v1/reports/requests', { token: other.session, body: { service: DV, lang: 'es' } })).json();
  assert.notEqual(kept.request.form_version, INTAKE_VERSION_DV_ES);
  const ia = await (await ctx.call('POST', '/v1/reports/requests', { token: other.session, body: { service: 'humanoid-adoption-assessment', lang: 'es' } })).json();
  assert.notEqual(ia.request.form_version, INTAKE_VERSION_DV_ES);
});
