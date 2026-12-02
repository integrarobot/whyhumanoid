import{fileURLToPath}from'node:url';
import{join,resolve}from'node:path';
import{mkdirSync}from'node:fs';
const root=new URL('../../../',import.meta.url);
export const controlOutputDirectory=process.env.WH_CONTROL_OUTPUT?resolve(process.env.WH_CONTROL_OUTPUT):fileURLToPath(new URL('../../outputs/simulators-task-controllers-2026-12-02/luna-elf/',root));
export function controlOutputFile(name){mkdirSync(controlOutputDirectory,{recursive:true});return join(controlOutputDirectory,name);}
