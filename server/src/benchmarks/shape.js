// Strict public-shape checking for the evaluated-configurations and benchmark-evidence-events snapshots (WH-EVAL3).
// Every container is closed (exact keys), and every allowed field has a type, enum, date, URL or id rule, so a private
// field, or an object substituted for text, a number or a list item, makes the reader fail closed. Pure and shared by
// the Worker readers and the generators' checks.

const DAY = /^\d{4}-\d{2}-\d{2}$/;
export const validDay = (v) => {
  if (typeof v !== 'string' || !DAY.test(v)) return false;
  const [y, m, d] = v.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
};
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;
const PRIVATE_LINK = /docs\.google\.com|drive\.google\.com|\/spreadsheets\/d\//i;
const MAX_TEXT = 20_000;

const RULES = {
  str: (v) => typeof v === 'string' && v.trim().length > 0 && v.length <= MAX_TEXT,
  text: (v) => typeof v === 'string' && v.length <= MAX_TEXT,
  num: (v) => typeof v === 'number' && Number.isFinite(v),
  int: (v) => Number.isSafeInteger(v) && v >= 0,
  bool: (v) => typeof v === 'boolean',
  day: validDay,
  iso: (v) => typeof v === 'string' && ISO.test(v) && !Number.isNaN(Date.parse(v)),
  https: (v) => {
    if (typeof v !== 'string' || /\s/.test(v) || PRIVATE_LINK.test(v)) return false;
    try { const u = new URL(v); return u.protocol === 'https:' && !u.username && !u.password; } catch { return false; }
  },
  hex16: (v) => typeof v === 'string' && /^[0-9a-f]{16}$/.test(v),
  hex40: (v) => typeof v === 'string' && /^[0-9a-f]{40}$/.test(v),
  benchmark: (v) => typeof v === 'string' && /^bm-[a-z0-9-]+$/.test(v) && v.length <= 120,
  protocol: (v) => typeof v === 'string' && /^bp-[a-z0-9]+(-[a-z0-9]+)*$/.test(v),
  configuration: (v) => typeof v === 'string' && /^cfg-[a-z0-9]+(-[a-z0-9]+)*$/.test(v),
  comparison: (v) => typeof v === 'string' && /^ccmp-[a-z0-9]+(-[a-z0-9]+)*$/.test(v),
  result: (v) => typeof v === 'string' && /^res-[a-z0-9-]+$/.test(v) && v.length <= 200,
  verification: (v) => typeof v === 'string' && /^vm-[a-z0-9]+(-[a-z0-9]+)*$/.test(v) && v.length <= 120,
  derived: (v) => typeof v === 'string' && /^dm-[a-z0-9]+(-[a-z0-9]+)*$/.test(v) && v.length <= 120,
  // A source publication date at the precision the source gives: a year, a month or a day.
  pubDate: (v) => typeof v === 'string' && (/^\d{4}$/.test(v) || (/^\d{4}-(0[1-9]|1[0-2])$/.test(v)) || validDay(v)),
  batch: (v) => typeof v === 'string' && /^[a-z0-9][a-z0-9-]{2,60}$/.test(v),
  changeRef: (v) => typeof v === 'string' && /^(bm|res|bp|cfg|ccmp)-[a-z0-9-]+(#[a-z_]+)?$/.test(v) && v.length <= 240,
  event: (v) => typeof v === 'string' && /^be_[0-9a-f]{16}$/.test(v),
  taskKey: (v) => typeof v === 'string' && /^bm-[a-z0-9-]+\|/.test(v) && v.length <= 400 && !/[\u0000-\u001f]/.test(v),
  digits: (v) => typeof v === 'string' && /^\d{6,15}$/.test(v),
};

// Spec forms: 'rule' or 'rule?' (null allowed); { enum: [...], nullable }; { list: spec, max }; { obj: { key: spec },
// optional: [keys] }; { map: spec, key: rule } (an object keyed by ids); { nullable: spec }; { equals: value }.
const MAX_PROBLEMS = 40;
export function shapeProblems(value, spec, path = '$') {
  const problems = [];
  const bad = (p, why) => { if (problems.length < MAX_PROBLEMS) problems.push(`${p}: ${why}`); };
  const walk = (v, s, p) => {
    if (problems.length >= MAX_PROBLEMS) return;
    if (typeof s === 'string') {
      const nullable = s.endsWith('?');
      const name = nullable ? s.slice(0, -1) : s;
      const rule = Object.hasOwn(RULES, name) ? RULES[name] : () => false;
      if (v === null && nullable) return;
      if (!rule(v)) bad(p, `expected ${s}`);
      return;
    }
    if (!s || typeof s !== 'object') { bad(p, 'unsupported spec'); return; }
    if (s.nullable) { if (v === null) return; return walk(v, s.nullable, p); }
    if (s.equals !== undefined) { if (JSON.stringify(v) !== JSON.stringify(s.equals)) bad(p, 'differs from the published contract'); return; }
    if (s.enum) { if (v === null && s.nullOk) return; if (!s.enum.includes(v)) bad(p, `expected one of ${s.enum.join(', ')}`); return; }
    if (s.list) {
      if (!Array.isArray(v)) return bad(p, 'expected a list');
      if (s.max !== undefined && v.length > s.max) return bad(p, `more than ${s.max} items`);
      v.forEach((x, i) => walk(x, s.list, `${p}[${i}]`));
      return;
    }
    if (s.map) {
      if (!v || typeof v !== 'object' || Array.isArray(v)) return bad(p, 'expected an object');
      for (const [k, x] of Object.entries(v)) {
        if (!Object.hasOwn(RULES, s.key) || !RULES[s.key](k)) bad(`${p}`, `unexpected key ${JSON.stringify(k).slice(0, 80)}`);
        else walk(x, s.map, `${p}.${k}`);
      }
      return;
    }
    if (s.obj) {
      if (!v || typeof v !== 'object' || Array.isArray(v)) return bad(p, 'expected an object');
      const optional = new Set(s.optional ?? []);
      // Own properties only on both sides: an inherited name (constructor, toString, __proto__...) is never allowed.
      for (const k of Object.keys(v)) if (!Object.hasOwn(s.obj, k)) bad(p, `unexpected key ${JSON.stringify(k).slice(0, 80)}`);
      for (const [k, ks] of Object.entries(s.obj)) {
        if (!Object.hasOwn(v, k)) { if (!optional.has(k)) bad(p, `missing ${k}`); continue; }
        walk(v[k], ks, `${p}.${k}`);
      }
      return;
    }
    bad(p, 'unsupported spec');
  };
  walk(value, spec, path);
  return problems;
}
