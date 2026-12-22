// Reviewed OpenRobotz facts. Never publish upstream editorial, guide text, images or private workbook fields.
export function checkEducation(rows) {
  const issues = [], seen = new Set();
  const only = (row, fields, slug) => {
    for (const k of Object.keys(row)) {
      if (!fields.split(' ').includes(k)) issues.push(slug + ': unexpected key ' + k);
      const v = row[k];
      if (/url$/i.test(k) && v && !/^https:\/\/[^/\s]+(?:\/|$)/.test(v)) issues.push(slug + ': expected HTTPS ' + k);
      if (typeof v === 'object' && v && !['specs','cost','activity','openness','upkeep','licensing','ecosystems','weeklyCommits'].includes(k)) issues.push(slug + ': unexpected object ' + k);
    }
  };
  if (!rows.length) issues.push('Empty Education project list');
  for (const r of rows) {
    const s = r.slug;
    only(r, 'slug name maker category url repoUrl repoCommit checkedAt ecosystems upkeep specs guideUrl cost openness licensing activity relatedPath', s);
    if (!/^[a-z0-9-]+$/.test(s) || seen.has(s) || r.url !== 'https://openrobotz.com/robots/' + s) issues.push('Invalid project identity ' + s);
    seen.add(s);
    if (!r.name || !r.maker || !r.repoUrl || !/^[a-f0-9]{40}$/.test(r.repoCommit) || !Date.parse(r.checkedAt)) issues.push(s + ': missing evidence');
    if (r.relatedPath && !/^\/(other-robots|humanoids)\/[a-z0-9-]+\/$/.test(r.relatedPath)) issues.push(s + ': invalid related page');
    if (!r.ecosystems.every(x => typeof x === 'string')) issues.push(s + ': ecosystem');
    only(r.upkeep, 'level latestAt capturedAt days stale', s);
    only(r.activity, 'weeklyCommits contributors stars capturedAt', s);
    if (r.activity.weeklyCommits && (r.activity.weeklyCommits.length !== 52 || !r.activity.weeklyCommits.every(x => Number.isInteger(x) && x >= 0))) issues.push(s + ': activity');
    only(r.licensing, 'hardware software sourceUrl', s);
    if (r.cost) {
      only(r.cost, 'amount currency scope qualifier sourceUrl', s);
      if (!r.cost.currency || !r.cost.scope || !Number.isFinite(r.cost.amount) || !r.cost.sourceUrl) issues.push(s + ': incomplete cost');
    }
    for (const item of r.specs) only(item, 'label value sourceUrl sourceLabel', s);
    if (Object.keys(r.openness).sort().join() !== 'bom,cad,code,guide,pcb,sim') issues.push(s + ': file keys');
    for (const file of Object.values(r.openness)) {
      only(file, 'state sourceUrl', s);
      if (!['yes','partial','na','unknown'].includes(file.state)) issues.push(s + ': invalid evidence state');
    }
  }
  return issues;
}
