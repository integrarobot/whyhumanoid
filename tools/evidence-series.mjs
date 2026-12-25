import { sourcePeriod } from '../server/src/public/status.js';
const source = value => /^https?:\/\/[^\s]+$/.test(value);
export function supplyEdge(edge) {
  const { status, url, model, component, verified, installation, version } = edge;
  if (!source(url) || !model || !component || !['planned','partnership','ordered','fitted','ended'].includes(status))
    throw Error('Unsupported relationship');
  if (status === 'fitted' && !(verified === true && installation === 'documented_use' && version))
    throw Error('Installation evidence required for this configuration');
  return {...edge};
}

// Observations retain their definitions and source. No roll-up across stages.
export function shipmentSeries(rows) {
  const ids = new Set();
  return rows.map(r => {
    const start = sourcePeriod(r.from), end = sourcePeriod(r.to);
    if (!r.id || ids.has(r.id) || !source(r.url) || !r.publisher || !r.definition || !r.model ||
        !start || !end || start.start > end.end || !Number.isSafeInteger(r.units) || r.units < 0 ||
        !['forecast','ordered','shipped','accepted','operating'].includes(r.stage))
      throw Error('Invalid volume observation');
    ids.add(r.id);
    return {...r};
  }).sort((a,b) => a.publisher.localeCompare(b.publisher) || a.from.localeCompare(b.from));
}

// Only documented uses name a part. Other relation kinds (mechanism only) are left out and never stop the build.
export function graph(relations, products, robots) {
  return relations.filter(r => r.evidence_status === 'documented_use').map(r => {
    const part = products.find(p => p.component_id === r.component_id);
    const robot = robots.find(m => String(m.id) === r.robot_model_id);
    if (!part || !robot || !r.sources.some(s => source(s.url)))
      throw Error('Unresolved configuration ' + r.relation_id);
    return {...r, maker:robot.Lab, componentMaker:part.manufacturer};
  });
}
