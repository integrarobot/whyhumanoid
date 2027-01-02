import {h,section,fine,root} from './kit.mjs';
import {stages,states,roles,scopes,kinds} from './model.mjs';
const label=x=>x.charAt(0).toUpperCase()+x.slice(1).replaceAll('-',' ');
const options=a=>a.map(v=>`<option value="${h(v)}">${h(label(v))}</option>`).join('');
const input=(key,prompt,required=false,type='text',limit=320,extra='')=>`<label>${h(prompt)}${required?' *':''}<input name="${key}" type="${type}" maxlength="${limit}" ${required?'required':''} ${extra}></label>`;
const select=(key,prompt,arr,required=true)=>`<label>${h(prompt)}${required?' *':''}<select name="${key}" ${required?'required':''}><option value="">${required?'Choose…':'None'}</option>${options(arr)}</select></label>`;
const box=(key,prompt)=>`<label>${h(prompt)} *<textarea rows="3" maxlength="1600" name="${key}" required></textarea></label>`;
const fieldset=(n,s)=>`<fieldset><legend>${h(n)}</legend><div class="ir-study-fields">${s}</div></fieldset>`;
export function studyTool(){
 return section('workbench','Build an evidence file for another robot','Explore the four factory cases, start a blank study, or open a study saved on this device. Each new observation links a dated source, what it supports, a decision and a check that could change it.',
 `<div class="ir-workbench" id="ir-study-tool" hidden>
 <div class="ir-actions">
 <button class="ir-btn" id="study-new" type="button">New study</button>
 <button class="ir-btn" id="study-sample" type="button">Factory cases</button>
 <button class="ir-btn" id="study-open" type="button">Open JSON file</button>
 <input type="file" id="study-file" aria-label="Open an evidence study in JSON format" accept=".json,application/json" hidden>
 <button class="ir-btn" id="study-export" type="button">Download study</button>
 <button class="ir-btn" id="study-csv" type="button">Export claims CSV</button>
 </div>
 <p class="ir-fine">Files are processed locally. Use public evidence only. Keep personal, patient and confidential data out. Download your JSON to retain new work before closing or leaving the page.</p>
 <p id="study-msg" role="status" aria-live="polite"></p>
 <div id="study-summary"></div>
 <div id="study-pickers" class="ir-tools">
 <label>Platform or site<select id="study-subject"></select></label>
 <label>Observation<select id="study-pick"></select></label>
 <button type="button" class="ir-btn" id="study-next">Next →</button></div>
 <article id="study-view" aria-live="polite"></article>
 <details class="ir-study-edit" id="study-edit"><summary>Append a new observation</summary>
 <p class="ir-fine">Required fields have an asterisk. Describe one source and one claim at a time. Use the same site name across observations. Record a correction as a new claim and link it below.</p>
 <form id="study-form" autocomplete="off">
 ${fieldset('Study and scope',
 input('studyId','Study ID in lowercase with hyphens',true,'text',86,'pattern="[a-z0-9]+(-[a-z0-9]+)*"')+
 input('checked','Review date',true,'date')+
 input('entity','Organisation or project',true)+select('level','Scope',scopes)+
 input('country','Market')+input('facility','Facility name for a site record')+
 input('manufacturer','Manufacturer',true)+input('product','Product',true)+input('version','Version')+input('configuration','Configuration')+
 input('task','Task',true)+input('acceptedUnit','Proposed unit of accepted work')+input('alternative','Alternative to test')+input('period','Period observed or undated',true))}
 ${fieldset('Evidence and decision',
 select('stage','Milestone',stages)+select('kind','Question',kinds)+select('status','Evidence status',states.filter(x=>x!=='independently-confirmed'))+
 input('nextReview','Review trigger or date')+
 box('assertion','What does this source establish?')+box('limitations','What remains uncertain?')+box('decision','Which decision does this affect?')+box('nextEvidence','What evidence would change it?')+
 select('relation','Link to earlier observation',['supersedes','contradicts'],false)+select('related','Earlier observation',[],false))}
 ${fieldset('Source',input('publisher','Publisher',true)+select('role','Source role',roles)+input('url','Source URL',true,'url',1800)+input('locator','Page, table, section or timestamp',true)+input('published','Publication date as known')+input('interest','Interest or funding'))}
 <details class="ir-study-episode"><summary>Link steps in one episode of work</summary>
 <p class="ir-fine">Use a non-identifying key shared by records about the same job. Repeat the same unit label. Use a whole step number for work and leave the step blank for an account of that work. Only group records when a source establishes the link.</p>
 ${fieldset('Optional episode',input('episodeId','Episode ID, lowercase with hyphens',false,'text',86,'pattern="[a-z0-9]+(-[a-z0-9]+)*"')+input('episodeUnit','One overall unit, e.g. one assembly')+input('episodeStep','Step number, if this records work',false,'text',6,'inputmode="numeric"')+input('episodeLabel','Step or account label'))}
 </details>
 <details class="ir-study-metric"><summary>Add a measure if the source reports one</summary>
 ${fieldset('Measure for the stated period',input('measure','Measure')+input('value','Value, without thousands separators')+input('unit','Unit of measure')+input('currency','Currency for costs, three letters',false,'text',3)+input('tax','Tax treatment')+input('costScope','What the price includes')+input('numerator','Numerator for a rate')+input('denominator','Denominator for a rate'))}</details>
 <p id="study-form-msg" role="status"></p><div class="ir-actions"><button class="ir-btn" type="submit">Add observation</button><button class="ir-btn" type="button" id="study-clear-form">Clear entry</button></div>
 </form></details>
 </div><noscript>Enable JavaScript to work with a study. The schema and examples are available as downloads.</noscript>`+
 fine(`To inspect the complete hospital file, <a href="${root}data/hospital-evidence.json" download>download the hospital study</a> and choose Open JSON file. The editor checks structure and references. Verification of the facts remains a research task.`));
}
