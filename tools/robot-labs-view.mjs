import { readFileSync } from 'node:fs';
const escape = (v) => String(v).replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
export function robotLabs() {
  const data = JSON.parse(readFileSync(new URL('../data/simulators/robot-labs.json', import.meta.url)));
  return validateRobotLabs(data);
}
export function validateRobotLabs(data) {
  if (data.schemaVersion !== 1 || !Array.isArray(data.experiments) || !/^\d{4}-\d{2}-\d{2}$/.test(data.reviewedAt)
    || Object.keys(data).some((k) => !['schemaVersion','reviewedAt','experiments'].includes(k))) throw new Error('Invalid robot experiment registry.');
  const ids = new Set();
  const fields = ['id','name','maker','path','kind','engine','description','configuration','manifest','source','modelLicence','policyLicence'];
  for (const lab of data.experiments) {
    if (!/^[a-z0-9-]+$/.test(lab.id) || ids.has(lab.id) || lab.path !== `/simulators/labs/${lab.id}/`
      || lab.manifest !== `/simulators/assets/robot-labs/${lab.id}/manifest.json` || Object.keys(lab).some((k) => !fields.includes(k))
      || fields.some((k) => typeof lab[k] !== 'string' || !lab[k].trim()) || lab.kind !== 'fresh-browser-physics'
      || new URL(lab.source).protocol !== 'https:') throw new Error('Invalid robot experiment entry.');
    ids.add(lab.id);
  }
  return data;
}
export function renderRobotLabs() {
  const data = robotLabs();
  return `<section id="robot-labs" class="method"><p class="eyebrow">Models, controllers and measured response</p><h2>Open robot experiments</h2><p>Explore a complete robot experiment, from its published physical model to the controller that moves it. Each lab identifies what runs here and what remains a source resource.</p>${data.experiments.map((lab) => `<article class="robot-lab-card"><p class="mode">${escape(lab.maker)} · ${escape(lab.engine)} · fresh computation in your browser</p><h3><a href="${escape(lab.path)}">${escape(lab.name)}</a></h3><p>${escape(lab.description)}</p><p class="meta">${escape(lab.configuration)}</p><p><a href="${escape(lab.path)}">Open the locomotion lab</a> · <a href="${escape(lab.path)}#source-guide">Explore the open stack</a></p></article>`).join('')}</section>`;
}
