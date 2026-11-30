// Persistent identifiers for tabs without an id column (Integrators, directories, Humanoids).
// An id is assigned once per (namespace, natural key) and stored in identity_registry; it is never derived
// from a display name and never regenerated. Display names seen for an id are kept as aliases.
// Rows without a usable natural key, or whose key repeats inside the tab, are marked unresolved and get an
// unstable pending id so they stay visible for review.
// A pending id already served is kept (Codex review of the Qualia batch, 30 Nov 2026): the sheet-row form
// (pending_<dataset>_r<row>_<list>) would change whenever a row is inserted above it, as when Qualia moved the second
// Reachy entry from sheet row 128 to 129. An unresolved row keeps the pending id D1 serves for exactly the same
// (list, name, URL) tuple, compared as written (never by URL alone, position or alias), when that tuple names exactly
// one served pending row and exactly one incoming unresolved row. Any other unresolved row takes the sheet-row form, or,
// if that id is already kept by another row, a fresh suffixed one (_2, _3...), so no two rows ever share an id. Such
// rows stay unresolved and identity_registry is never written for them. Still one D1 read per tab, none per row.

import { newId } from '../crypto.js';

export function hostKey(url) {
  try {
    const { hostname } = new URL(url);
    return hostname.toLowerCase().replace(/^www\./, '') || null;
  } catch {
    return null;
  }
}

export function urlKey(url) {
  try {
    const u = new URL(url);
    const path = u.pathname.replace(/\/+$/, '').toLowerCase();
    return `${u.hostname.toLowerCase().replace(/^www\./, '')}${path}`;
  } catch {
    return null;
  }
}

// One read per tab; the registry writes are returned as prepared statements so the caller can commit them in the
// same transaction as the rows. A Worker invocation allows about 1,000 D1 calls, so nothing here may scale with
// the number of rows (the first live import stopped at 499 identities when it made two calls per row).
export async function resolveIdentities(db, dataset, prefix, rows, now) {
  const warnings = [];
  const statements = [];
  const planned = { inserted: 0, updated: 0 };
  const keysInTab = new Map();
  for (const row of rows) if (row.naturalKey) keysInTab.set(row.naturalKey, (keysInTab.get(row.naturalKey) ?? 0) + 1);

  // One read per tab: the registered identities and the pending rows D1 serves, together.
  const { results } = await db
    .prepare("SELECT 'registry' AS kind, natural_key, id, aliases FROM identity_registry WHERE namespace = ? UNION ALL SELECT 'pending' AS kind, NULL AS natural_key, row_id AS id, data AS aliases FROM premium_rows WHERE dataset = ? AND row_id LIKE 'pending!_%' ESCAPE '!'")
    .bind(dataset, dataset)
    .all();
  const known = new Map(results.filter((r) => r.kind === 'registry').map((r) => [r.natural_key, r]));

  // Served pending ids by exact (list, name, URL); only tuples naming exactly one served row count.
  const tuple = (d) => (d?.name && d?.url ? JSON.stringify([d.list ?? '', String(d.name), String(d.url)]) : null);
  const servedBy = new Map();
  for (const r of results.filter((x) => x.kind === 'pending')) {
    const t = tuple(JSON.parse(r.aliases));
    if (t) servedBy.set(t, servedBy.has(t) ? null : r.id);
  }
  const unresolved = rows.filter((row) => !row.id && (!row.naturalKey || keysInTab.get(row.naturalKey) > 1));
  const incoming = new Map();
  for (const row of unresolved) { const t = tuple(row.data); if (t) incoming.set(t, (incoming.get(t) ?? 0) + 1); }
  const kept = new Set();
  const formed = [];

  for (const row of rows) {
    if (row.id) continue;
    if (!row.naturalKey || keysInTab.get(row.naturalKey) > 1) {
      const t = tuple(row.data);
      const served = t && incoming.get(t) === 1 ? servedBy.get(t) : null;
      if (served) {
        row.id = served;
        kept.add(served);
      } else {
        formed.push(row);
      }
      row.data.identity_status = 'unresolved';
      continue;
    }
    const existing = known.get(row.naturalKey);
    if (existing) {
      row.id = existing.id;
      const aliases = JSON.parse(existing.aliases);
      if (row.alias && !aliases.includes(row.alias)) aliases.push(row.alias);
      planned.updated += 1;
      statements.push(
        db
          .prepare('UPDATE identity_registry SET aliases = ?, last_seen = ? WHERE namespace = ? AND natural_key = ?')
          .bind(JSON.stringify(aliases), now, dataset, row.naturalKey),
      );
    } else {
      row.id = newId(prefix);
      planned.inserted += 1;
      statements.push(
        db
          .prepare('INSERT INTO identity_registry (namespace, natural_key, id, aliases, first_seen, last_seen) VALUES (?, ?, ?, ?, ?, ?)')
          .bind(dataset, row.naturalKey, row.id, JSON.stringify(row.alias ? [row.alias] : []), now, now),
      );
    }
    row.data.identity_status = 'resolved';
  }
  // New pending ids after the kept ones are known: the sheet-row form, suffixed when a kept id already holds it.
  for (const row of formed) {
    const base = `pending_${dataset}_r${row.sheetRow}${row.data.list ? `_${row.data.list}` : ''}`;
    let id = base;
    for (let n = 2; kept.has(id); n += 1) id = `${base}_${n}`;
    row.id = id;
    kept.add(id);
  }
  for (const row of rows) {
    if (row.data.identity_status !== 'unresolved') continue;
    warnings.push(`${dataset} sheet row ${row.sheetRow}: ${row.naturalKey ? `natural key "${row.naturalKey}" repeats` : 'no natural key'}; served with unstable id ${row.id}`);
  }
  return { warnings, statements, ...planned };
}
