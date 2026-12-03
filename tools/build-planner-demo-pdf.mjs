#!/usr/bin/env node
// Generate the public fictional sample with the same renderer as the paid integration diagnostic.
import { readFileSync, writeFileSync } from 'node:fs';
import { renderAgenteReport } from '../server/src/planner/agente-report.js';
import { validateRelease } from '../server/src/planner/release.js';
import { DEMO_PATH, DEMO_PDF_PATH, palletisingDemo } from './planner-demo.mjs';

const { scope, content, caseId, date } = palletisingDemo;
const validated = validateRelease(content, { final: true, audience: scope.answers.report_audience });
if (validated.error) throw new Error(`Invalid demo release: ${JSON.stringify(validated.problems)}`);

const bytes = Buffer.from(await renderAgenteReport({
  scope, content: validated.content, releaseId: caseId, date,
  publicSampleUrl: `https://whyhumanoid.com${DEMO_PATH}`,
}));
const file = new URL(`..${DEMO_PDF_PATH}`, import.meta.url);

if (process.argv.includes('--check')) {
  if (!bytes.equals(readFileSync(file))) throw new Error('Public demo PDF is stale. Run node tools/build-planner-demo-pdf.mjs.');
  console.log('The public sample PDF matches the fictional Planner case.');
} else {
  writeFileSync(file, bytes);
  console.log(`Generated ${DEMO_PDF_PATH} from ${caseId}.`);
}
