import assert from 'node:assert/strict';
import test from 'node:test';
import {radar} from './source-radar.mjs';
test('repeat links do not earn points and unreviewed sources stay unscored',()=>{
  const a={url:'https://example.org/a',date:'2026-12-02'};
  const refs=[a,{...a,url:a.url+'?utm_source=x'}, {...a,url:'https://example.org/b'}];
  assert.equal(radar(refs)[0].score,null);
  const review={url:a.url,detected:'2026-12-01',claim:'one',primary:true,reviewer:'test',locator:'page 2',outcome:'addition',language:'ja'};
  const [g]=radar(refs,[review,{...review,url:refs[2].url},{...review,outcome:'correction'}]);
  assert.deepEqual([g.unique,g.repeats,g.additions,g.primary,g.duplicateClaims,g.corrections,g.score],[2,1,1,1,1,1,0]);
  assert.deepEqual(g.languages,['ja']);
  assert.throws(()=>radar(refs,[review,review]));
});
