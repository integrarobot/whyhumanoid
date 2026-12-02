import{controlOutputDirectory}from'./paths.mjs';
import{readFileSync,writeFileSync,mkdirSync}from'node:fs';
import{physicalMJCF}from'../../../simulators/assets/physical-model-mjcf.js';
const root=new URL('../../../',import.meta.url),out=process.argv[2]??controlOutputDirectory;mkdirSync(out,{recursive:true});
for(const id of ['limx_luna','bxi_elf2']){const manifest=JSON.parse(readFileSync(new URL(`simulators/assets/physical-models/${id}/manifest.json`,root)));for(const task of['pickup','transport']){const scene=physicalMJCF(manifest,{task,mass:task==='pickup'?.6:2,friction:.8,objectX:task==='pickup'?.55:-.55,objectY:task==='pickup'?-.28:-.3});writeFileSync(`${out}/${id}${task==='transport'?'-transport':''}.xml`,scene.xml);}}
console.log(out);
