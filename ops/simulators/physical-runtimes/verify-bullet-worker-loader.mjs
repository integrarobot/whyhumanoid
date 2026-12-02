import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
const base=new URL('../../../simulators/assets/vendor/ammo/task/',import.meta.url),js=readFileSync(new URL('ammo.wasm.js',base),'utf8'),wasm=new Uint8Array(readFileSync(new URL('ammo.wasm.wasm',base))),provenance=JSON.parse(readFileSync(new URL('provenance.json',base),'utf8'));

test('Classic worker uses the verified WASM bytes without Node or worker-relative network fallback',async()=>{
 for(const [name,bytes] of [['ammo.wasm.js',Buffer.from(js)],['ammo.wasm.wasm',wasm]]){const expected=provenance.files.find(f=>f.path===name);assert.equal(bytes.byteLength,expected.bytes);assert.equal(createHash('sha256').update(bytes).digest('hex'),expected.sha256);}
 let fetches=0;const consoleMessages=[];
 const context=vm.createContext({WorkerGlobalScope:function WorkerGlobalScope(){},self:{location:{href:'https://example.invalid/simulators/assets/physical-worker.js?v=release'}},fetch:async()=>{fetches++;throw new Error('Unverified worker-relative binary fetch is forbidden by this regression');},performance,setTimeout,clearTimeout,console:{log:(...v)=>consoleMessages.push(v),error:(...v)=>consoleMessages.push(v),warn:(...v)=>consoleMessages.push(v)}});
 assert.equal(vm.runInContext('typeof process',context),'undefined');assert.equal(vm.runInContext('typeof require',context),'undefined');
 vm.runInContext(js,context,{filename:'reviewed-bullet-task-classic.js'});
 const factory=vm.runInContext('WhTaskBullet',context);assert.equal(typeof factory,'function');
 const native=await factory({wasmBinary:wasm,locateFile:name=>`https://example.invalid/simulators/assets/vendor/ammo/task/${name}`});
 assert.equal(fetches,0,'The checked bytes must be consumed; Node filesystem and worker-relative fetch cannot rescue the load');
 for(const name of ['btRigidBody','btMultiBody','btTaskGraphHull','btTaskRaycaster'])assert.equal(typeof native[name],'function',`${name} is a real native export`);
 const vector=new native.btVector3(1,2,3);try{assert.equal(vector.x(),1);assert.equal(vector.y(),2);assert.equal(vector.z(),3);}finally{native.destroy(vector);}
 assert.ok(!consoleMessages.some(v=>v.some(x=>/abort|empty/i.test(String(x)))));
});
