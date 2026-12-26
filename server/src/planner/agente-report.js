// The PDF and the Planner use the same release authored against the approved case snapshot.
import { sha256Hex } from '../crypto.js';
import { reportChapters } from './report-chapters.js';
import { makeReportLayout } from './report-pdf-layout.js';
import { translateReport } from './report-labels-es.js';
import { VISUAL_MODELS, checkScene, label, ledger, physicalTests, replayUrl, testText } from '../../../simulators/assets/task-replay/model.mjs';

// Generated drafts must be regenerated when the layout changes. Issued releases retain their stored file.
const REPORT_LAYOUT_VERSION = 6;

export async function agenteReportName(scopeJson, contentJson) {
  const digest = await sha256Hex(JSON.stringify([REPORT_LAYOUT_VERSION, scopeJson, contentJson]));
  return `agente-release-${digest}.pdf`;
}

export async function renderAgenteReport({ scope, content, releaseId, date, caseId }) {
  const layout = await makeReportLayout({ releaseId, date, language:scope.answers?.report_language });
  const { edition, decision, chapters } = translateReport(reportChapters(scope, content),scope.answers?.report_language);
  layout.cover({
    title: edition.title, audience: edition.audience+(content.report_sections?.length?(scope.answers?.report_language==='es'?' · Generado y comprobado por IA':' · Generated and checked by AI'):''), decision, company: scope.answers?.company_name,
    approvedRevision: scope.approved_revision, caseRevision: scope.case_revision, caseId,
  });
  for (const chapter of chapters) layout.chapter(chapter);
  if (content.task_replay) layout.chapter(replayChapter(content.task_replay, { caseId, releaseId, language: scope.answers?.report_language }));
  else if (content.task_replay_absence) layout.chapter(absenceChapter(content.task_replay_absence, scope.answers?.report_language));
  return layout.save();
}

// The frozen scene of the release, summarised in the report language, with its private link. Built already translated, so
// every entry is raw.
export function replayChapter(scene, { caseId, releaseId, language }) {
  const t = (k, v) => label(language, k, v), raw = { raw: true };
  const check = checkScene(scene);
  const model = scene.visual_model ? VISUAL_MODELS[scene.visual_model] : null;
  return {
    step: 3, title: t('title'), fresh: true, items: [
      { label: t('title'), text: t('terms'), raw: true },
      [t('task'), `${scene.task.title} (${scene.task.key})`, raw], [t('option'), `${scene.option.title} (${scene.option.key})`, raw], [t('configuration'), scene.option.configuration, raw], [t('robot_class'), `${t(scene.robot_class)} · ${t(scene.pattern)}`, raw],
      [t('visual_model'), model ? `${model.name} · ${model.authors} · ${model.licence}. ${t('model_note')}` : t('generic'), raw],
      [t('area'), `${scene.area.length} × ${scene.area.width} m · ${scene.obstacles.length} ${t('obstacles').toLowerCase()}`, raw],
      [t(check.status), [...check.conflicts, ...check.undetermined].map((c) => t('c_' + c.kind, { label: c.label, point: c.point })).join('\n') || t('pace'), raw],
      { headers: [t('group'), t('basis'), t('source'), t('class')], widths: [0.2, 0.2, 0.38, 0.22], rows: ledger(scene).map((l) => [t(l.group), t(l.basis), l.source, t(l.class)]) },
      [t('tests'), physicalTests(scene, check).map((x, i) => `${i + 1}. ${testText(language, x)}`).join('\n'), raw],
      ...(caseId && releaseId ? [{ privateLink: { label: language === 'es' ? 'Abrir la simulación privada de este informe' : 'Open the private simulation of this report', url: replayUrl(caseId, releaseId, language) } }] : []),
      [language === 'es' ? 'Acceso' : 'Access', language === 'es' ? `Requiere iniciar sesión con la cuenta del caso. La escena queda congelada con la versión ${releaseId} y no cambia con las ediciones del planificador.` : `Requires signing in with the case account. The scene is frozen with release ${releaseId} and does not change with Planner edits.`, raw],
    ],
  };
}

// The justified absence of a scene, in the report language.
export function absenceChapter(absence, language) {
  const t = (k) => label(language, k), raw = { raw: true };
  return { step: 3, title: t('absent_title'), fresh: false, items: [
    [t('absent_reason'), absence.reason, raw],
    [t('absent_pending'), absence.pending_measurements.map((m, i) => `${i + 1}. ${m}`).join('\n'), raw],
    { label: t('title'), text: t('terms'), raw: true },
  ] };
}
