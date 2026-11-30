// Persistent identifiers for tabs without an id column (Integrators, directories, Humanoids).
// An id is assigned once per (namespace, natural key) and stored in identity_registry; it is never derived
// from a display name and never regenerated. Display names seen for an id are kept as aliases.
// Rows without a usable natural key, or whose key repeats inside the tab, are marked unresolved and get an
// unstable pending id so they stay visible for review.
// A pending id already served is kept (Codex review of the Qualia batch, 30 Nov 2026): the sheet-row form
// (pending_<dataset>_r<row>_<list>) would change whenever a row is inserted above it, as when Qualia moved the second
// Reachy entry from sheet row 128 to 129. An unresolved row keeps the pending id D1 serves for exactly the same
// (list, name, URL) tuple, compared as written (never by URL alone, position or alias), when that tuple names exactly
// one served pending row and exactly one incoming unresolved row; only that match may reuse a served id. This policy
// covers rows with a directory tuple (list, name and URL: Software, Other Robots). Reserved before any id is formed:
// every pending id D1 serves for such a row (kept this time or not), every id an incoming row already carries and each id
// assigned in this import. An unmatched directory row takes the sheet-row form, or its first unused suffix (_2, _3...)
// when that form is reserved, so it never recovers a historical id by its position (a rename or a changed URL in the
// same row, an ambiguous served tuple). Rows without such a tuple (Humanoids without a page, Container handling) keep the
// earlier sheet-row form, suffixed only on a collision with a reserved id, so an unchanged import keeps their ids. No two
// rows ever share an id; pending rows stay unresolved and identity_registry is never written for them. Still one D1 read
// per tab, none per row.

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
  // Reserved before any id is formed: every pending id D1 serves for a directory row and every id an incoming row carries.
  const reserved = new Set();
  for (const r of results.filter((x) => x.kind === 'pending')) {
    const t = tuple(JSON.parse(r.aliases));
    if (!t) continue;
    reserved.add(r.id);
    servedBy.set(t, servedBy.has(t) ? null : r.id);
  }
  for (const row of rows) if (row.id) reserved.add(row.id);
  const unresolved = rows.filter((row) => !row.id && (!row.naturalKey || keysInTab.get(row.naturalKey) > 1));
  const incoming = new Map();
  for (const row of unresolved) { const t = tuple(row.data); if (t) incoming.set(t, (incoming.get(t) ?? 0) + 1); }
  const formed = [];

  for (const row of rows) {
    if (row.id) continue;
    if (!row.naturalKey || keysInTab.get(row.naturalKey) > 1) {
      const t = tuple(row.data);
      const served = t && incoming.get(t) === 1 ? servedBy.get(t) : null;
      if (served) {
        // The validated unique match reuses its own served id (reserved, but its own).
        row.id = served;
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
  // New pending ids, in sheet order, after every reservation is known: the sheet-row form, or its first unused suffix.
  for (const row of formed) {
    const base = `pending_${dataset}_r${row.sheetRow}${row.data.list ? `_${row.data.list}` : ''}`;
    let id = base;
    for (let n = 2; reserved.has(id); n += 1) id = `${base}_${n}`;
    row.id = id;
    reserved.add(id);
  }
  for (const row of rows) {
    if (row.data.identity_status !== 'unresolved') continue;
    warnings.push(`${dataset} sheet row ${row.sheetRow}: ${row.naturalKey ? `natural key "${row.naturalKey}" repeats` : 'no natural key'}; served with unstable id ${row.id}`);
  }
  return { warnings, statements, ...planned };
}
