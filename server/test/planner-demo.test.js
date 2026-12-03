import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PDFDict, PDFDocument, PDFName, PDFString } from 'pdf-lib';
import { DEMO_PATH, DEMO_PDF_PATH, demoCosts, palletisingDemo } from '../../tools/planner-demo.mjs';

test('the public Planner preview and sample report stay in sync with the fictional palletising case', async () => {
  const script = fileURLToPath(new URL('../../tools/build-planner-demo-pdf.mjs', import.meta.url));
  execFileSync(process.execPath, [script, '--check']);

  const site = readFileSync(new URL('../../deployment-planner/index.html', import.meta.url), 'utf8');
  assert.ok(site.includes(palletisingDemo.caseId));
  assert.ok(site.includes(`href="${DEMO_PDF_PATH}?v=`));
  for (const { cost } of demoCosts()) assert.ok(site.includes(`$${cost.toFixed(2)}`));

  const bytes = readFileSync(new URL(`../..${DEMO_PDF_PATH}`, import.meta.url));
  const pdf = await PDFDocument.load(bytes);
  const links = pdf.getPage(0).node.Annots().asArray().map((ref) => {
    const link = pdf.context.lookup(ref, PDFDict);
    return link.lookup(PDFName.of('A'), PDFDict).lookup(PDFName.of('URI'), PDFString).decodeText();
  });
  assert.match(pdf.getTitle(), /sample report/i);
  assert.deepEqual(links, [`https://whyhumanoid.com${DEMO_PATH}`, 'https://whyhumanoid.com/deployments/#agente']);
});
