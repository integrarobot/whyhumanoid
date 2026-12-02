// Recompute every source-model task in its own WASM process, never from a replay.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const root=new URL('../../../',import.meta.url),results=[];
for(const modelId of ['unitree_h2','unitree_h1_2','unitree_r1','limx_luna','bxi_elf2'])for(const task of ['transport','pickup']){
  const command=spawnSync(process.execPath,['--no-warnings',fileURLToPath(new URL('tools/simulators/check-source-task.mjs',root)),modelId,task],{encoding:'utf8',timeout:180000,maxBuffer:2*1024*1024});
  assert.equal(command.status,0,`${modelId}/${task}: ${command.stderr}\n${command.stdout}`);
  const result=JSON.parse(command.stdout.trim().split('\n').at(-1));assert.equal(result.passed,true);results.push(result);
  console.log(`${modelId}/${task}: passed, ${result.elapsedS.toFixed(3)} s, lift ${result.summary.maximumLiftM.toFixed(3)} m, travel ${result.summary.maximumObjectTravelM.toFixed(3)} m`);
}
const paths=['tools/simulators/check-source-task.mjs','simulators/assets/physical-source-task-world.js','simulators/assets/physical-unitree-control-world.js','simulators/assets/physical-unitree-control-policy.js','simulators/assets/physical-h2-policy.js','simulators/assets/physical-luna-elf-control.js','simulators/assets/physical-luna-elf-control-walk.js','simulators/assets/physical-luna-elf-control-hybrid.js','simulators/assets/physical-task-tools.js','simulators/assets/physical-stable-pd.js','simulators/assets/physical-engines/mujoco.js','simulators/assets/physical-model-mjcf.js'];
for(const dir of ['physical-unitree-control','physical-luna-elf-control'])for(const name of readdirSync(new URL(`simulators/assets/${dir}/`,root)))if(/\.(json|f32)$/.test(name))paths.push(`simulators/assets/${dir}/${name}`);
const evidence={schemaVersion:1,checkedAt:new Date().toISOString(),kind:'fresh-wasm-node-computation',scope:'Free articulated source robots and free objects, source motor effort caps, no root motion prescription or external body support. Contact-activated ideal grips do not simulate finger closure. These specific task fixtures do not validate hardware or general controller robustness.',files:paths.map(path=>({path,sha256:createHash('sha256').update(readFileSync(new URL(path,root))).digest('hex')})),results};
if(process.argv.includes('--write'))writeFileSync(new URL('./baselines.json',import.meta.url),JSON.stringify(evidence,null,2)+'\n');
