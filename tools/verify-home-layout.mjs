#!/usr/bin/env node
// Read-only acceptance checks for the simplified home, locally or in production.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const arg = (key, fallback) => process.argv.includes(key) ? process.argv[process.argv.indexOf(key) + 1] : fallback;
const base = arg('--base', 'http://127.0.0.1:8799').replace(/\/$/, '');
const out = arg('--out', null);
if (out) mkdirSync(out, { recursive: true });
const expected = [86, 16, 6, 1, 138, 7, 30, 144, 58, 97];
const failures = [], observations = [];
let checks = 0;
const check = (ok, message) => { checks += 1; if (!ok) failures.push(message); };
const browser = await chromium.launch();
let model;
for (const width of [1440, 1024, 768, 390, 320]) {
  const context = await browser.newContext({ viewport: { width, height: 1000 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  check((await page.goto(base + '/', { waitUntil: 'load' })).status() === 200, `${width}: home responds`);
  for (const panel of await page.locator('details.rf-extras').all()) {
    if (!await panel.evaluate(el => el.open)) await panel.locator(':scope > summary').click();
  }
  await page.waitForSelector('#rows .row');
  await page.evaluate(() => document.fonts.ready);
  model = await page.$eval('#data', el => JSON.parse(el.textContent));
  const ids = await page.$$eval('#rows .row', rows => rows.map(row => Number(row.dataset.id)));
  check(JSON.stringify(ids) === JSON.stringify(expected), `${width}: exactly Javier's ten robots in order`);
  check(await page.locator('.featured-more a').getAttribute('href') === '/humanoids/', `${width}: complete catalogue link follows the ten rows`);
  const geometry = await page.evaluate(() => {
    const rect = s => { const r = document.querySelector(s).getBoundingClientRect(); return { x:r.x,y:r.y,width:r.width,right:r.right,height:r.height }; };
    return { list:rect('.ledger'), dossier:rect('#dossier'), table:rect('#db-index'), copy:rect('.home-db-copy'),
      overflow:document.documentElement.scrollWidth-innerWidth, title:parseFloat(getComputedStyle(document.querySelector('#humanoids .h2')).fontSize) };
  });
  check(geometry.overflow <= 1, `${width}: no horizontal overflow (${geometry.overflow})`);
  check(geometry.title >= 48, `${width}: larger Humanoids title`);
  if (width > 1180) check(geometry.dossier.x >= geometry.list.right, `${width}: robot record remains to the right of the list`);
  if (width > 700) check(geometry.copy.x >= geometry.table.right && geometry.table.width < geometry.copy.width, `${width}: narrow category table left, description right`);
  else check(geometry.copy.y >= geometry.table.y + geometry.table.height, `${width}: category columns stack on mobile`);
  for (const id of expected) {
    const row = page.locator(`#rows .row[data-id="${id}"]`);
    await row.click();
    check(await row.getAttribute('aria-current') === 'true', `${width}: robot ${id} is selected`);
    check(await page.locator(`#dossier a[href="${model.pages.robots[id]}"]`).count() > 0, `${width}: robot ${id} links to its exact permanent record`);
    const image = page.locator('#dossier img');
    check(await image.count() > 0, `${width}: robot ${id} retains its image`);
    if (await image.count()) {
      await image.first().evaluate(img => img.decode().catch(() => {}));
      check(await image.first().evaluate(img => img.naturalWidth > 0), `${width}: robot ${id} image loads`);
    }
    if (width <= 1180) {
      check(await page.locator('#dossier').evaluate(el => el.classList.contains('open')), `${width}: record opens on mobile`);
      await page.keyboard.press('Escape');
      check(!(await page.locator('#dossier').evaluate(el => el.classList.contains('open'))), `${width}: Escape closes the record`);
    }
  }
  const totals = await page.$$eval('.platform-bars b', es => es.map(e => Number(e.textContent)));
  check(totals.reduce((a,b) => a+b,0) === model.publication.counts.humanoids, `${width}: platform chart accounts for every catalogue model`);
  check(await page.locator('.component-reviews, #evo-car [data-chart="components"]').count() === 0, `${width}: component content is absent from home`);
  check(await page.locator('#db-panel > *').count() === 0, `${width}: no component table is loaded under the category index`);
  check(await page.locator('#evo-car .evo-slide').count() === 6, `${width}: other evolution charts retained`);
  check(await page.locator('#method a[href="/method/"]').count() === 1 && await page.locator('footer .site-foot a').count() >= 9, `${width}: method and footer retained`);
  for (const [key, count] of Object.entries(model.publication.counts)) {
    const value = Number((await page.locator(`footer [data-public-metric="${key}"] b`).textContent()).replaceAll(',',''));
    check(value === count, `${width}: footer ${key} agrees with the canonical source`);
  }
  check(await page.locator('[data-visit-through], [data-visit-count], [data-metric="subscribers"], [data-public-metric="subscribers"], [data-metric="completed-reports"], [data-public-metric="completed-reports"]').count() === 0, `${width}: only catalogue figures appear`);
  if (out && [1440,390].includes(width)) {
    await page.locator('#humanoids').scrollIntoViewIfNeeded();
    await page.screenshot({path:resolve(out, `humanoids-${width}.png`)});
    await page.locator('#countries').screenshot({path:resolve(out, `charts-${width}.png`)});
    await page.locator('#database').screenshot({path:resolve(out, `database-${width}.png`)});
  }
  observations.push({width,geometry,ids,platformTotal:totals.reduce((a,b)=>a+b,0),errors});
  check(!errors.length, `${width}: no script errors: ${errors.join('; ')}`);
  await context.close();
}
const page = await browser.newPage();
check((await page.goto(base+'/humanoids/',{waitUntil:'load'})).status()===200,'full humanoid category responds');
const links = await page.locator('main a').evaluateAll(as=>as.map(a=>a.getAttribute('href')));
const excluded = new Set([...(model.not_robots??[]),...(model.uncertain??[])]);
check(model.models.filter(m=>!excluded.has(m.id)).every(m=>links.includes(model.pages.robots[m.id])),'every identified robot remains linked from the full category');
await browser.close();
const report={base,checks,failures,observations};
if(out)writeFileSync(resolve(out,'verification.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({checks,failures},null,2));
if(failures.length)process.exitCode=1;
