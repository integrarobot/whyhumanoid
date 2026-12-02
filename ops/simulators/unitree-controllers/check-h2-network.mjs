import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createH2VelocityPolicy} from '../../../simulators/assets/physical-h2-policy.js';
const root=new URL('../../../',import.meta.url),read=p=>readFileSync(new URL(p,root));
const weights=read('simulators/assets/physical-unitree-control/h2-agile.f32');
const policy=createH2VelocityPolicy(JSON.parse(read('simulators/assets/physical-unitree-control/h2-agile.json')),new Float32Array(weights.buffer,weights.byteOffset,weights.byteLength/4));
const fixtures=JSON.parse(read('ops/simulators/unitree-controllers/h2-network-fixtures.json'));
let maximum=0;for(const [i,fixture]of fixtures.entries()){const actual=policy.evaluate(fixture.input);for(const [name,expected]of Object.entries(fixture.output)){const a=actual[name].flat(Infinity),b=expected.flat(Infinity);assert.equal(a.length,b.length);const error=Math.max(...a.map((v,j)=>Math.abs(v-b[j])));maximum=Math.max(maximum,error);assert.ok(error<5e-5,`fixture${i} ${name}: ${error}`);}}
console.log(JSON.stringify({fixtures:fixtures.length,maximumAbsoluteError:maximum,passed:true}));
