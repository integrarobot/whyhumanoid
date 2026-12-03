import { readFileSync,writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { programmesFromWorkbook,programmeProblems,PROGRAMS_FILE } from '../server/src/deployments/programs.js';
const root=new URL('../',import.meta.url);const read=p=>JSON.parse(readFileSync(new URL(p,root),'utf8'));
export const readProgrammes=()=>read(PROGRAMS_FILE);
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const arg=n=>process.argv.includes(n)?process.argv[process.argv.indexOf(n)+1]:null;
 const rows=read('data/preview/deployments.json').rows,from=arg('--from');
 if(process.argv.includes('--check')){const s=readProgrammes();const e=programmeProblems(s,rows);if(e.length)throw Error(e.join('\n'));if(from&&JSON.stringify(programmesFromWorkbook(JSON.parse(readFileSync(from)),s.exported_at,rows))!==JSON.stringify(s))throw Error('Programme master differs');console.log(`${s.programs.length} reviewed programmes valid`);}
 else {if(!from||!arg('--exported-at'))throw Error('--from and --exported-at required');const s=programmesFromWorkbook(JSON.parse(readFileSync(from)),arg('--exported-at'),rows);writeFileSync(new URL(PROGRAMS_FILE,root),JSON.stringify(s,null,1)+'\n');console.log(`${s.programs.length} programmes exported`);}
}
