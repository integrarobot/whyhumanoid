import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const site = path.resolve(process.argv[2] || path.join(here, 'site'));
const assert = (value, message) => { if (!value) throw new Error(message); };
async function filesAt(dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const nested = await Promise.all(entries.map(entry => entry.isDirectory() ? filesAt(path.join(dir, entry.name)) : [path.join(dir, entry.name)]));
  return nested.flat();
}
const files = (await filesAt(site)).filter(file => file.endsWith('.html'));
const pages = new Map();
for (const file of files) {
  const html = await fs.readFile(file, 'utf8');
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
  assert(new Set(ids).size === ids.length, `Duplicate HTML id: ${file}`);
  assert(html.includes('lang="en"'), `Missing English page language: ${file}`);
  pages.set(file, {html, ids: new Set(ids)});
}
let internalLinks = 0, citationLinks = 0, references = 0;
for (const [file, page] of pages) {
  for (const match of page.html.matchAll(/\b(?:href|src)="([^"]+)"/g)) {
    const value = match[1].replaceAll('&amp;', '&');
    if (/^https:\/\//.test(value)) continue;
    assert(!/^[a-z]+:/i.test(value), `Unsupported link scheme in ${file}: ${value}`);
    const [pathname, fragment] = value.split('#');
    let target = pathname ? path.resolve(path.dirname(file), decodeURIComponent(pathname)) : file;
    assert(target === site || target.startsWith(site + path.sep), `Link escapes preview: ${value}`);
    const stat = await fs.stat(target).catch(()=>null);
    assert(stat, `Broken link ${path.relative(site, file)} -> ${value}`);
    if (stat.isDirectory()) target = path.join(target,'index.html');
    if (fragment) assert(pages.get(target)?.ids.has(decodeURIComponent(fragment)), `Broken fragment ${path.relative(site,file)} -> ${value}`);
    internalLinks++;
    if (fragment?.startsWith('ref-')) citationLinks++;
  }
  references += [...page.html.matchAll(/<li id="ref-/g)].length;
  assert(!/\son[a-z]+\s*=/i.test(page.html), `Inline event handler found: ${file}`);
  assert(!/<(?:iframe|object|embed)\b/i.test(page.html), `Unexpected embedded object: ${file}`);
}

const domPath = process.env.WH_WIKI_JSDOM_PATH;
let browserLogic = { status: 'not run', reason: 'Set WH_WIKI_JSDOM_PATH to an installed jsdom directory to exercise DOM behavior.' };
if (domPath) {
  const { JSDOM } = await import(pathToFileURL(path.join(domPath,'lib/api.js')).href);
  const js = await fs.readFile(path.join(site,'wiki/assets/wiki.js'),'utf8');
  const homepage = pages.get(path.join(site,'wiki/index.html')).html;
  const dom = new JSDOM(homepage, {runScripts:'outside-only', url:'https://preview.invalid/wiki/'});
  dom.window.matchMedia = () => ({matches:false}); dom.window.eval(js);
  const input = dom.window.document.querySelector('#concept-search');
  const cards = [...dom.window.document.querySelectorAll('.concept-card')];
  assert(cards.length === 10, `Expected 10 initial concepts, got ${cards.length}`);
  input.value = '__no-such-concept__'; input.dispatchEvent(new dom.window.Event('input'));
  assert(cards.every(card=>card.hidden), 'No-match search still displays a concept');
  assert(!dom.window.document.querySelector('.no-results').hidden, 'No-match message missing');
  input.value = 'planetary'; input.dispatchEvent(new dom.window.Event('input'));
  const selected = cards.filter(card=>!card.hidden);
  assert(selected.length > 0 && selected.length < cards.length, 'Search does not narrow the collection');
  input.value=''; input.dispatchEvent(new dom.window.Event('input'));
  assert(cards.every(card=>!card.hidden), 'Clearing search does not restore all concepts');
  assert(dom.window.document.querySelector('label[for="concept-search"]'), 'Search has no label');
  for (const [file,page] of pages) {
    if (!page.html.includes('class="article"')) continue;
    const article = new JSDOM(page.html, {runScripts:'outside-only'});
    article.window.matchMedia = () => ({matches:true});
    let prints=0; article.window.print = () => {prints++;}; article.window.eval(js);
    assert(!article.window.document.querySelector('.contents details').open, `Mobile TOC not collapsed: ${file}`);
    assert(article.window.document.querySelectorAll('h1').length===1, `Wrong heading hierarchy: ${file}`);
    assert(article.window.document.querySelectorAll('.references li').length > 0, `Article has no citations: ${file}`);
    article.window.document.querySelector('.print-button').click(); assert(prints===1, `Print button not functional: ${file}`);
    article.window.close();
  }
  dom.window.close();
  browserLogic = { status:'passed', checks:['Search matches, no matches and reset','Search label','Native mobile contents state','One page title per article','References present','Print action'] };
}
const report = {status:'passed',pages:files.length,internalLinks,citationLinks,references,browserLogic,visualBrowserQA:'not run: CUA runtime unavailable',production:'not deployed: local review artifact'};
await fs.writeFile(path.join(here,'verification.json'), JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));
