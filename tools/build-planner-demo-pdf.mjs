#!/usr/bin/env node
// Render the public sample from the fictional Planner case. --check needs only Node and the server dependencies.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { validateRelease } from '../server/src/planner/release.js';
import { DEMO_PDF_PATH, palletisingDemo } from './planner-demo.mjs';
import { renderDemoReportHtml, REPORT_PAGES, REPORT_TITLE } from './planner-report/report-view.mjs';

const requireServer = createRequire(new URL('../server/package.json', import.meta.url));
const { PDFDocument } = requireServer('pdf-lib');
const { scope, content, date } = palletisingDemo;
const validated = validateRelease(content, { final: true, audience: scope.answers.report_audience });
if (validated.error) throw new Error(`Invalid demo release: ${JSON.stringify(validated.problems)}`);

const html = renderDemoReportHtml();
const sourceStamp = `Public sample source SHA-256 ${createHash('sha256').update(html).digest('hex')}`;
const file = new URL(`..${DEMO_PDF_PATH}`, import.meta.url);

function checkPageCount(pdf) {
  if (pdf.getPageCount() !== REPORT_PAGES) {
    throw new Error(`Report printed ${pdf.getPageCount()} pages, expected ${REPORT_PAGES}. Check the print layout.`);
  }
}

if (process.argv.includes('--check')) {
  const pdf = await PDFDocument.load(readFileSync(file), { updateMetadata: false });
  checkPageCount(pdf);
  if (pdf.getTitle() !== REPORT_TITLE || pdf.getSubject() !== sourceStamp) {
    throw new Error('Public demo PDF is stale. Run node tools/build-planner-demo-pdf.mjs.');
  }
  console.log(`The ${REPORT_PAGES}-page sample PDF matches the fictional Planner case and report layout.`);
} else if (process.argv.includes('--html')) {
  process.stdout.write(html);
} else {
  const chrome = process.env.CHROME || [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  ].find(existsSync);
  if (!chrome) throw new Error('Set CHROME to the Chrome or Chromium executable to build the sample PDF.');

  const dir = mkdtempSync(join(tmpdir(), 'wh-planner-report-'));
  try {
    const source = join(dir, 'report.html');
    const printed = join(dir, 'report.pdf');
    writeFileSync(source, html);
    execFileSync(chrome, [
      '--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--no-first-run',
      '--no-pdf-header-footer', `--user-data-dir=${join(dir, 'chrome')}`,
      `--print-to-pdf=${printed}`, pathToFileURL(source).href,
    ], { timeout: 45000, stdio: 'pipe' });

    const pdf = await PDFDocument.load(readFileSync(printed), { updateMetadata: false });
    checkPageCount(pdf);
    pdf.setTitle(REPORT_TITLE);
    pdf.setAuthor('Why Humanoid? · Integrarobot');
    pdf.setSubject(sourceStamp);
    const timestamp = new Date(`${date}T00:00:00Z`);
    pdf.setCreationDate(timestamp);
    pdf.setModificationDate(timestamp);
    writeFileSync(file, await pdf.save());
    console.log(`Generated ${REPORT_PAGES} pages at ${DEMO_PDF_PATH}.`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
