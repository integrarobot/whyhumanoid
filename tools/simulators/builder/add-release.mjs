// Record a release of Robot Simulator Builder from the ZIP built by integrarobot/robotics-agents.
// Usage: node tools/simulators/builder/add-release.mjs <zip> <notes.json>
// A published ZIP never changes: a version that is already recorded with other bytes is refused.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const root = new URL('../../../', import.meta.url), list = new URL('tools/simulators/builder/releases.json', root), [zip, notes] = process.argv.slice(2);
const bytes = readFileSync(zip), entry = JSON.parse(readFileSync(notes, 'utf8')), file = `robot-simulator-builder-${entry.version}.zip`, sha256 = createHash('sha256').update(bytes).digest('hex');
const data = existsSync(list) ? JSON.parse(readFileSync(list, 'utf8')) : { releases: [] }, old = data.releases.find((r) => r.version === entry.version);
if (old && old.sha256 !== sha256) throw new Error(`Version ${entry.version} is already recorded with another SHA-256. Use a new version number.`);
const release = { version: entry.version, date: entry.date, file, bytes: bytes.length, sha256, source: entry.source, tested: entry.tested, evidence: entry.evidence, status: entry.status, ...(entry.notice && { notice: entry.notice }) };
data.releases = [release, ...data.releases.filter((r) => r.version !== entry.version)];
mkdirSync(new URL('simulators/builder/', root), { recursive: true });
writeFileSync(new URL(`simulators/builder/${file}`, root), bytes); writeFileSync(new URL(`simulators/builder/${file}.sha256`, root), `${sha256}  ${file}\n`); writeFileSync(list, `${JSON.stringify(data, null, 2)}\n`);
console.log(file, bytes.length, sha256);
