import { readFileSync, readdirSync } from 'node:fs';
import { crc32 } from 'node:zlib';
import { esc, inline, renderMarkdown } from './editorial-view.mjs';
import { AGENTE_ICONS, AGENTE_STEPS } from '../server/src/planner/agente-method.js';
import { renderMethodGlyph } from './agente-view.mjs';

export const PLANNER_AGENTS_PATH = '/planner/agents/';
const slugs = ['agente', 'persona'];
const agenteSteps = new Map(AGENTE_STEPS.map((step) => [step.id, step]));
const personaGlyphs = {
  'agree-purpose': [
    ['circle', { cx: 11, cy: 13, r: 8 }], ['circle', { cx: 11, cy: 13, r: 4 }],
    ['path', { d: 'm11 13 10-10m-5 0h5v5' }],
  ],
  'listen-on-shift': [
    ['path', { d: 'M3 4h14v11H7l-4 4zM7 8h6m-6 3h4' }],
    ['path', { d: 'M20 8h2v13l-4-3h-7' }],
  ],
  'allocate-work': [
    ['path', { d: 'M3 12h5m0 0 4-6h8m-3-3 3 3-3 3M8 12l4 6h8m-3-3 3 3-3 3' }],
  ],
  'plan-supervision': [
    ['path', { d: 'M12 2 4 5v5c0 6 4 10 8 12 4-2 8-6 8-12V5z' }],
    ['path', { d: 'm8 12 3 3 5-6' }],
  ],
  'organise-shift': [
    ['path', { d: 'M4 6h16v15H4zM8 3v6m8-6v6M4 11h16m-12 4h3m2 0h3m-8 3h3' }],
  ],
  'train-roles': [
    ['path', { d: 'm2 9 10-5 10 5-10 5zM6 11v5c3 2 9 2 12 0v-5m4-2v7' }],
  ],
  'compare-shifts': [
    ['path', { d: 'M12 6C9 4 6 4 3 5v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1zm0 0v14M6 9h3m-3 4h3m6-1 1 1 3-3' }],
  ],
};
const root = new URL('./planner-agent-content/', import.meta.url);
const css = readFileSync(new URL('../assets/planner-agents.css', import.meta.url), 'utf8');
const logo = readFileSync(new URL('../assets/whyhumanoid-logo.svg', import.meta.url)).toString('base64');
const spec = (slug) => JSON.parse(readFileSync(new URL(`${slug}/workflow.json`, root), 'utf8'));
const pathFor = (slug) => `${PLANNER_AGENTS_PATH}${slug}/`;
const zipFor = (slug) => `${pathFor(slug)}why-humanoid-${slug}.zip`;
export const plannerAgentPaths = [PLANNER_AGENTS_PATH, ...slugs.map(pathFor)];

const documents = [
  ['01-requirements', 'Requirements intake'],
  ['02-development-checklist', 'Development checklist'],
  ['03-agent-operation', 'Agent operation'],
];

function renderBody(markdown, subgroup = false) {
  const body = markdown.replace(/^---\n[\s\S]*?\n---\n\n/, '').replace(/^# .+\n\n/, '');
  return body.trim().split(/\n\s*\n/).map((block) => {
    if (!block.startsWith('| ')) return renderMarkdown(block).replaceAll('<h2>', subgroup ? '<h4>' : '<h3>').replaceAll('</h2>', subgroup ? '</h4>' : '</h3>');
    const [head, , ...rows] = block.split('\n').map((line) => line.slice(1, -1).split('|').map((cell) => inline(cell.trim())));
    return `<div class="pa-table" tabindex="0" role="region" aria-label="${esc(head.join(', '))}"><table><thead><tr>${head.map((cell) => `<th scope="col">${cell}</th>`).join('')}</tr></thead><tbody>${rows.map((row) => `<tr>${row.map((cell) => `<td>${cell}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  }).join('\n');
}

function findMarkdown(directory, prefix = '') {
  return readdirSync(new URL(prefix, directory), { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name)).flatMap((entry) => {
    const path = `${prefix}${entry.name}`;
    if (entry.isDirectory()) return findMarkdown(directory, `${path}/`);
    if (!path.endsWith('.md')) throw new Error(`Unexpected planner agent source ${path}`);
    return [[path, readFileSync(new URL(path, directory), 'utf8')]];
  });
}

function packageContent(slug) {
  const directory = new URL(`${slug}/`, root);
  const md = (name) => readFileSync(new URL(name, directory), 'utf8');
  const docs = documents.map(([id, title]) => ({ id, title, body: renderBody(md(`${id}.md`)) }));
  const tools = [['AGENTS.md', md('AGENTS.md')], ...['skills/', 'schedules/'].flatMap((dir) => findMarkdown(directory, dir))];
  return { docs, tools };
}

function workflow(s, skillHref) {
  const phases = s.phases.map((step) => {
    const method = agenteSteps.get(step.methodStep);
    const label = method?.title ?? step.label;
    const glyph = method ? AGENTE_ICONS[method.symbol] : personaGlyphs[step.skill];
    if (!label || !glyph) throw new Error(`Missing workflow label or icon for ${step.skill}`);
    return `<li><div class="pa-phase-heading"><span class="pa-phase-icon">${renderMethodGlyph(glyph)}</span><span class="pa-phase">${esc(label)}</span></div><strong>${esc(step.title)}</strong><p>${esc(step.summary)}</p>${skillHref ? `<a href="${skillHref(step.skill)}" aria-label="Read the skill: ${esc(step.title)}">Read the skill</a>` : ''}</li>`;
  });
  return `<div class="pa-diagram">
<div class="pa-step"><strong>Start and load context</strong><p>${esc(s.activate)}</p></div>
<ol class="pa-phases">${phases.join('\n')}</ol>
<div class="pa-step"><strong>Review the proposed result</strong><p>${esc(s.review)}</p></div>
<div class="pa-branches"><div class="pa-step"><strong>Ready for a decision</strong><p>${esc(s.release)}</p></div><div class="pa-step pa-pending"><strong>Evidence or approval pending</strong><p>${esc(s.pending)}</p></div></div>
<div class="pa-step"><strong>Record and resume</strong><p>${esc(s.record)}</p></div>
</div>`;
}

function pagesForPackage(slug) {
  const s = spec(slug);
  const { docs, tools } = packageContent(slug);
  const sections = docs.map(({ id, title, body }) => `<section class="pa-doc" id="${id}"><h2>${esc(title)}</h2>${body}</section>`).join('\n');
  const content = (items) => items.map(([path, text]) => {
    const title = text.match(/^# (.+)$/m)?.[1];
    const id = path.startsWith('skills/') ? `skill-${path.split('/')[1]}` : path.replace(/\.md$/, '').replaceAll('/', '-').toLowerCase();
    const timetable = text.match(/^cron: "([^"]+)"\ntimezone: (.+)\nstatus: (.+)$/m);
    const schedule = timetable ? `<p>Schedule <code>${esc(timetable[1])}</code> · ${esc(timetable[2])} · ${esc(timetable[3])}</p>` : '';
    return `<article class="pa-doc" id="${id}"><h3>${esc(title)}</h3>${schedule}${renderBody(text, true)}</article>`;
  }).join('\n');
  return `<article class="entity pa-agent">
<header class="pa-hero pa-package-hero"><div><p class="kicker">Deployment Planner · Agent package</p><h1>${esc(s.title)}</h1><p class="lede">${esc(s.description)}</p></div><p class="pa-download"><a href="${zipFor(slug)}" download>Download the ${esc(s.title)} agent ZIP</a></p></header>
<section id="workflow" class="pa-workflow" aria-labelledby="pa-workflow-title"><h2 id="pa-workflow-title">Workflow</h2>${workflow(s, (name) => `#skill-${name}`)}</section>
<nav class="pa-links" aria-label="Package contents"><a href="#workflow">Workflow</a>${docs.map(({ id, title }) => `<a href="#${id}">${esc(title)}</a>`).join('')}<a href="#agent-instructions">Agent instructions</a><a href="#skills">Skills</a><a href="#scheduled-reviews">Scheduled reviews</a></nav>
${sections}
<section id="agent-instructions"><h2>Agent instructions</h2>${renderBody(tools[0][1])}</section>
<section id="skills"><h2>Skills</h2>${content(tools.filter(([path]) => path.startsWith('skills/')))}</section>
<section id="scheduled-reviews"><h2>Scheduled reviews</h2><p>Configure and test these reviews on your agent platform before enabling them.</p>${content(tools.filter(([path]) => path.startsWith('schedules/')))}</section>
<p><a href="${PLANNER_AGENTS_PATH}">All Planner agents</a> · <a href="/app/#planner">Open your Planner</a></p>
</article>`;
}

export function plannerAgentPages() {
  return [
    { path: PLANNER_AGENTS_PATH, title: 'Planner agents', description: 'Download agents for planning the robot task and redesigning work around the robot.', body: `<article class="entity pa-agent"><header class="pa-hero"><p class="kicker">Deployment Planner</p><h1>Planner agents</h1><p class="lede">Use one agent to plan the robot task and the other to redesign how the team works around it.</p></header><div class="pa-cards">${slugs.map((slug) => { const s = spec(slug); return `<section class="pa-doc"><h2><a href="${pathFor(slug)}">${esc(s.title)}</a></h2><p>${esc(s.description)}</p><p><a href="${pathFor(slug)}">View the ${esc(s.title)} workflow and documents</a></p><p><a href="${zipFor(slug)}" download>Download the ${esc(s.title)} agent ZIP</a></p></section>`; }).join('')}</div><p><a href="/app/#planner">Open your Planner</a></p></article>` },
    ...slugs.map((slug) => ({ path: pathFor(slug), title: `${spec(slug).title} agent`, description: spec(slug).description, body: pagesForPackage(slug) })),
  ];
}

function offlineDocument(s, title, content) {
  const nav = [...documents, ['04-workflow', 'Workflow']].map(([id, label]) => `<a href="${id}.html">${esc(label)}</a>`).join('');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)} · ${esc(s.title)} · Why Humanoid?</title>
<style>
:root{color-scheme:dark;--ink-0:#0b0c0e;--ink-1:#111316;--line-2:#35363a;--bone:#EAE6DD;--bone-2:#c3bdb3;--amber:#F0A23B;--amber-hi:#FFBA5E;--f-serif:"Instrument Serif",Georgia,serif}
body{margin:0;background:var(--ink-0);color:var(--bone);font:16px/1.6 "Instrument Sans",Arial,sans-serif}main{max-width:70rem;margin:auto;padding:clamp(16px,5vw,56px)}a{color:var(--amber-hi)}.pa-brand{display:flex;align-items:center;gap:12px;font-weight:650}h1{font:400 clamp(36px,6vw,64px)/1.08 var(--f-serif);margin:.35em 0}p.kicker{color:var(--amber-hi)}
${css}
@media print{:root{color-scheme:light;--ink-0:white;--ink-1:white;--bone:black;--bone-2:#242424;--amber:#614017;--amber-hi:#614017;--line-2:#aaa}main{max-width:none;padding:0}.pa-links{display:none}.pa-table{overflow:visible}.pa-table table{min-width:0}.pa-step,.pa-phases li{break-inside:avoid}}
</style></head><body><main class="pa-agent"><header class="pa-hero"><div class="pa-brand"><img width="32" height="32" src="data:image/svg+xml;base64,${logo}" alt="">Why Humanoid?</div><p class="kicker">Deployment Planner · ${esc(s.title)}</p><h1>${esc(title)}</h1><p>${esc(s.description)}</p></header><nav class="pa-links" aria-label="Package documents">${nav}</nav>${content}</main></body></html>\n`;
}

// Standard ZIP, using stored UTF-8 members and a fixed DOS date for byte-for-byte rebuilds.
function zip(entries) {
  const files = [];
  const directory = [];
  let offset = 0;
  for (const [path, content] of entries) {
    const name = Buffer.from(path);
    const bytes = Buffer.from(content);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(0x5d89, 12);
    local.writeUInt32LE(crc32(bytes), 14);
    local.writeUInt32LE(bytes.length, 18);
    local.writeUInt32LE(bytes.length, 22);
    local.writeUInt16LE(name.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    local.copy(central, 6, 4, 30);
    central.writeUInt32LE(offset, 42);
    files.push(local, name, bytes);
    directory.push(central, name);
    offset += local.length + name.length + bytes.length;
  }
  const index = Buffer.concat(directory);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(index.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...files, index, end]);
}

export function plannerAgentDownloads() {
  return new Map(slugs.map((slug) => {
    const s = spec(slug);
    const { docs, tools } = packageContent(slug);
    const html = docs.map(({ id, title, body }) => [`${id}.html`, offlineDocument(s, title, body)]);
    html.push(['04-workflow.html', offlineDocument(s, 'Workflow', workflow(s))]);
    return [zipFor(slug).slice(1), zip([...html, ...tools])];
  }));
}
