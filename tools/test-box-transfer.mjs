import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {trial,pose,compareMotion} from '../planner/box-transfer/engine.mjs'
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8')
test('one Planner link in the template and in the generated page',()=>{
 for(const path of ['tools/services-view.mjs','planner/index.html']){
  assert.equal(read(path).split('href="/planner/box-transfer/"').length,2)
 }
 assert.match(read('planner/box-transfer/index.html'),/<html lang="en">/)
})
test('03.1 cycle and flow regression, stable English JSON',()=>{
 const runs=compareMotion(0)
 assert.deepEqual(runs,compareMotion(0))
 assert.deepEqual(runs.map(r=>r.cycle===null?null:+r.cycle.toFixed(3)),[18,19.7,26.075,null])
 assert.deepEqual(runs.map(r=>r.candidates.filter(c=>!c.fail).length),[0,3,2,0])
 assert.deepEqual(runs.map(r=>r.flow?.metrics.good??null),[167,151,114,null])
 assert.equal(runs[2].selected.side,.85)
 assert.equal(runs[3].completed,0)
 for(const {flow} of runs.slice(0,3)){
  const m=flow.metrics
  assert.equal(m.entered,m.good+m.wip+m.scrap)
 }
 assert.doesNotMatch(JSON.stringify(runs),/simulad|rechaz|caja|[áéíóúñ]/i)
})
test('travel, clearance and peak velocity over 123 synthetic configurations',()=>{
 for(let j=-20;j<=20;j++)for(let i=1;i<=3;i++){
  const r=trial(i,j/20),s=r.spec
  assert.equal(Boolean(r.selected),i!==3&&j<=7)
  assert.deepEqual(pose(r,0).box,s.A)
  if(!r.selected){assert.deepEqual(pose(r,99).box,s.A);continue}
  assert.deepEqual(pose(r,r.cycle).box,s.B)
  assert.deepEqual(pose(r,r.cycle).tool,s.home)
  let last=pose(r,0)
  for(let k=1;k<=Math.ceil(r.cycle*100);k++){
   const next=pose(r,k/100)
   next.tool.forEach((x,d)=>assert(Math.abs(x-last.tool[d])<=s.peak[d]*.01+1e-7))
   assert(Math.abs(next.box[0])>.54||Math.abs(next.box[1]-s.barrier.center[1])>s.barrier.size[1]/2+.23)
   last=next
  }
 }
 for(const x of [NaN,null,1.01,'0',Infinity])assert.throws(()=>trial(1,x),/out of range/)
})

import {compareOutput,outputText} from '../planner/box-transfer/en.mjs'
test('output gaps use the correct denominator and leave rejected routes unestimated',()=>{
 const [cart,...routes]=compareMotion(0)
 const gaps=routes.map(r=>compareOutput(cart.flow.metrics.good,r.flow?.metrics.good))
 assert.deepEqual(gaps.map(g=>g&&[Math.round(g.belowManualPct),Math.round(g.increaseToMatchPct)]),[[10,11],[32,46],null])
 assert.match(outputText('Blocked path',undefined,gaps[2]),/No output estimate/)
 assert.match(outputText('Direct route',167,compareOutput(167,167)),/matching the cart/)
 assert.equal(compareOutput(167,0).increaseToMatchPct,null)
})

test('rejection at the barrier or beyond reach cannot become a slow cycle',()=>{
 for(const [index,offset,reason] of [[3,0,/Obstacle/],[1,.4,/travel/],[2,.5,/travel/]]){
  const r=compareMotion(offset)[index]
  assert.deepEqual([r.flow,r.cycle,r.selected,r.completed],[null,null,null,0])
  assert.equal(r.candidates.length,3)
  for(const c of r.candidates){assert.match(c.fail.reason,reason);assert.equal(c.cycle,null)}
  assert.deepEqual(pose(r,60).box,r.spec.A)
 }
 assert.ok(trial(1,.35).selected)
})
