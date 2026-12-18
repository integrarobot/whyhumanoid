import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { themeOptions } from './investment-landscape.mjs';
import { readDesk } from './investment-view.mjs';
const html = readFileSync(new URL('../investment/index.html',import.meta.url),'utf8');
test('Research routes preserve listings and theses and have matching results',()=>{
  assert.equal(html.split('data-roles="').length-1,readDesk().securities.length);
  assert.equal(html.split('data-theme="').length-1,readDesk().theses.length);
  for (const q of themeOptions) assert.ok([...html.matchAll(/data-theme="([^"]*)"/g)].some(m=>m[1].split('|').includes(q)));
  for (const [,id] of html.matchAll(/href="#(cases-[^"]+)"/g)) assert.ok(html.includes('id="'+id+'"'));
  for(const id of ['landscape','technology','exposure','hypotheses','emerging','investor-glossary','comparator','funding-history','etf-comparator']) assert.equal(html.split('id="'+id+'"').length,2);
});
