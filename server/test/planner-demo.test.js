import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFString } from 'pdf-lib';
import { DEMO_PATH, DEMO_PDF_PATH, demoCosts, palletisingDemo } from '../../tools/planner-demo.mjs';
import { renderDemoReportHtml, REPORT_PAGES, REPORT_TITLE } from '../../tools/planner-report/report-view.mjs';

test('the public Planner and 20-page diagnostic use the same fictional case', async () => {
  const script = fileURLToPath(new URL('../../tools/build-planner-demo-pdf.mjs', import.meta.url));
  execFileSync(process.execPath, [script, '--check']);

  const site = readFileSync(new URL('../../deployment-planner/index.html', import.meta.url), 'utf8');
  const report = renderDemoReportHtml();
  assert.ok(site.includes(palletisingDemo.caseId));
  assert.ok(report.includes(palletisingDemo.caseId));
  assert.ok(site.includes(`href="${DEMO_PDF_PATH}?v=`));
  for (const { cost } of demoCosts()) {
    assert.ok(site.includes(`$${cost.toFixed(2)}`));
    assert.ok(report.includes(`$${cost.toFixed(2)}`));
  }

  const bytes = readFileSync(new URL(`../..${DEMO_PDF_PATH}`, import.meta.url));
  const pdf = await PDFDocument.load(bytes);
  const links = pdf.getPage(0).node.Annots().asArray().map((ref) => {
    const link = pdf.context.lookup(ref, PDFDict);
    return link.lookup(PDFName.of('A'), PDFDict).lookup(PDFName.of('URI'), PDFString).decodeText();
  });
  assert.equal(pdf.getTitle(), REPORT_TITLE);
  assert.equal(pdf.getPageCount(), REPORT_PAGES);
  assert.deepEqual(links, [`https://whyhumanoid.com${DEMO_PATH}`, 'https://whyhumanoid.com/deployments/#agente']);

  const index = pdf.getPage(1).node.Annots().asArray().map((ref) => pdf.context.lookup(ref, PDFDict));
  const destinations = pdf.catalog.lookup(PDFName.of('Dests'), PDFDict);
  const internalLinks = index.filter((link) => link.has(PDFName.of('Dest')));
  assert.equal(internalLinks.length, REPORT_PAGES - 2);
  for (const [i, link] of internalLinks.entries()) {
    const target = link.lookup(PDFName.of('Dest'), PDFName);
    assert.equal(destinations.lookup(target, PDFArray).get(0).toString(), pdf.getPage(i + 2).ref.toString());
  }
});
