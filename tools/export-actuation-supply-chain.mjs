// Actuation supply chain (8 Dec 2026): the public snapshot data/components/actuation-supply-chain.json, exported only
// from the four optional native master tabs (server/src/actuation/contract.js). Fails, and keeps the previous snapshot,
// on any problem. Without the tabs it writes nothing.
//   node --no-warnings tools/export-actuation-supply-chain.mjs --from <private export> --exported-at <ISO>
//   node --no-warnings tools/export-actuation-supply-chain.mjs --check [--from <private export>]
import { readFileSync, writeFileSync, existsSync, renameSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { FILE, fromWorkbook, actuationProblems } from '../server/src/actuation/contract.js';

const root = new URL('../', import.meta.url);
export const publishedComponentIds = () => new Set(JSON.parse(readFileSync(new URL('data/preview/hardware.json', root), 'utf8')).rows.map((r) => r.component_id));
export const readActuation = () => (existsSync(new URL(FILE, root)) ? JSON.parse(readFileSync(new URL(FILE, root), 'utf8')) : null);
const body = (s) => `${JSON.stringify(s, null, 1)}\n`;

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const arg = (k) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : undefined);
    const from = arg('--from');
    const componentIds = publishedComponentIds();
    if (process.argv.includes('--check')) {
      const snap = readActuation();
      if (!snap) { console.log('Actuation supply chain: no public snapshot; nothing to check.'); }
      else {
        const p = actuationProblems(snap, { componentIds });
        if (p.length) throw new Error(p.join('\n'));
        if (from) {
          const next = fromWorkbook(JSON.parse(readFileSync(from, 'utf8')), snap.exported_at, { componentIds });
          if (!next || body(next) !== body(snap)) throw new Error('The workbook differs from the published actuation supply chain snapshot');
        }
        console.log(`Actuation supply chain: ${snap.counts.branches} branches, ${snap.counts.nodes} nodes, ${snap.counts.relations} relations, ${snap.counts.metrics} metrics valid.`);
      }
    } else if (from) {
      const at = arg('--exported-at');
      if (!at || Number.isNaN(Date.parse(at))) throw new Error('--exported-at <ISO> is required');
      const next = fromWorkbook(JSON.parse(readFileSync(from, 'utf8')), new Date(at).toISOString(), { componentIds });
      if (!next) { console.log('Actuation supply chain: the four tabs are absent; nothing written.'); }
      else {
        const tmp = new URL(`${FILE}.tmp`, root);
        writeFileSync(tmp, body(next));
        renameSync(tmp, new URL(FILE, root));
        console.log(`Actuation supply chain: wrote ${FILE} (${JSON.stringify(next.counts)}).`);
      }
    } else throw new Error('Use --from <private export> --exported-at <ISO>, or --check [--from <private export>]');
  } catch (e) { console.error(e.message); process.exitCode = 1; }
}
