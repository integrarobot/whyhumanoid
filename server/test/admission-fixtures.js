// Installs migration 0019 on a test database and guards the given datasets (none: the migration alone).
import { readFileSync } from 'node:fs';

export const ATLAS = ['deployments', 'entities', 'evidence-links', 'deployment-updates'];
export async function installAdmission(db, guarded = ATLAS) {
  const sql = readFileSync(new URL('../migrations/0019_import_admission.sql', import.meta.url), 'utf8').replace(/^--.*$/gm, '');
  for (const s of sql.split(/;\s*(?=CREATE |$)/)) if (s.trim()) await db.prepare(s).run();
  for (const d of guarded) await db.prepare('INSERT INTO import_guard_scopes VALUES (?)').bind(d).run();
}
