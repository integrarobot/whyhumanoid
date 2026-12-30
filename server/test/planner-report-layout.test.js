import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PDFArray, PDFDict, PDFDocument, PDFName } from 'pdf-lib';
import { palletisingDemo } from '../../tools/planner-demo.mjs';
import { reportChapters } from '../src/planner/report-chapters.js';
import { renderAgenteReport } from '../src/planner/agente-report.js';

const sample = () => {
  const { scope, content } = structuredClone(palletisingDemo);
  Object.assign(scope.answers, {
    site_photos: 'https://files.example.org/private-photo?access=test',
    site_videos: 'https://files.example.org/private-video',
    visual_evidence_notes: 'A repeat jam at 14 s and the route during recovery.',
    workspace: 'A shared aisle crosses the pallet exit.',
    existing_systems: 'Existing conveyor and label printer.',
    decision_rights: 'The site safety lead can pause the trial.',
    additional: 'Quality requires that labels remain visible.',
  });
  return { scope, content: {
    ...content, business_summary: 'Compare the investment and trial the cheaper change first.',
    technical_summary: 'Test handoffs and changeover in two carton formats.',
  } };
};

test('audience changes the main explanation and priorities without changing the assessed costs or scope', () => {
  const { scope, content } = sample();
  const reports = Object.fromEntries(['executive', 'technical', 'mixed'].map(report_audience => [
    report_audience, reportChapters({ ...scope, answers: { ...scope.answers, report_audience } }, content),
  ]));
  assert.equal(reports.executive.chapters[0].items[0][1], content.business_summary);
  assert.match(reports.executive.chapters[1].title, /accepted unit/);
  assert.equal(reports.technical.chapters[0].items[0][1], content.technical_summary);
  assert.match(reports.technical.chapters[1].title, /process envelope/);
  assert.ok(reports.mixed.chapters[0].items.some((item) => item[1] === content.technical_summary));

  const costs = (report) => report.chapters.flatMap(x => x.items.find(item => item.bars)?.bars ?? []);
  assert.ok(costs(reports.executive).length >= 3);
  assert.deepEqual(costs(reports.executive), costs(reports.technical));
  assert.deepEqual(costs(reports.technical), costs(reports.mixed));
  for (const { chapters } of Object.values(reports)) {
    const draft = JSON.stringify(chapters);
    assert.match(draft, /1 photo link\(s\) and 1 video link\(s\)/);
    assert.match(draft, /repeat jam at 14 s/);
    assert.match(draft, /labels remain visible/);
    assert.doesNotMatch(draft, /files\.example\.org/);
  }
});

test('the detailed diagnostic has a navigable contents page, including for chapters that share a page', async () => {
  const { scope, content } = sample();
  const bytes = await renderAgenteReport({ scope, content, releaseId: 'rel_layout_test', date: '2026-12-03' });
  const pdf = await PDFDocument.load(bytes);
  assert.ok(pdf.getPageCount() >= 17 && pdf.getPageCount() <= 24, `${pdf.getPageCount()} pages`);
  const indices = pdf.getPages().filter(p => p.node.Annots()?.asArray().some(ref => pdf.context.lookup(ref, PDFDict).has(PDFName.of('Dest'))));
  const links = indices.flatMap(p => p.node.Annots().asArray().map(ref => pdf.context.lookup(ref, PDFDict)));
  const chapters = reportChapters(scope, content).chapters;
  assert.equal(links.length, chapters.length);
  for (const link of links) {
    const destination = link.lookup(PDFName.of('Dest'), PDFArray);
    assert.ok(pdf.getPages().some(p => p.ref === destination.get(0)));
    assert.equal(destination.get(1).decodeText(), 'XYZ');
  }
});

test('private replay uses only the authenticated case route', async () => {
  const {scope,content}=sample();
  const pdf=await PDFDocument.load(await renderAgenteReport({scope,content,caseId:'case_synthetic',releaseId:'rel_test',date:'2026-12-24'}));
  const links=pdf.getPage(0).node.Annots().asArray().map(ref=>pdf.context.lookup(ref,PDFDict).lookup(PDFName.of('A'))?.lookup(PDFName.of('URI'))?.decodeText());
  assert.equal(links.filter(url=>url==='https://whyhumanoid.com/app/#planner/case_synthetic/diagnostic').length,1);
});
