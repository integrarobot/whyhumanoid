// The PDF and the Planner use the same release authored against the approved case snapshot.
import { sha256Hex } from '../crypto.js';
import { reportChapters } from './report-chapters.js';
import { makeReportLayout } from './report-pdf-layout.js';
import { translateReport } from './report-labels-es.js';

// Generated drafts must be regenerated when the layout changes. Issued releases retain their stored file.
const REPORT_LAYOUT_VERSION = 4;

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
  return layout.save();
}
