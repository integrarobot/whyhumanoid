// Short price labels for the robot cards on the home page (26 Dec 2026). Every label is derived from an amount quoted
// literally in the record's own "Price / availability" text; nothing is converted between currencies or estimated.
// The card always carries that full text (exact amount, currency, date, conditions and seller) next to the label.
//
// tools/home-prices.json holds the reviewed text of each record in full. A label is shown only while the record's text
// is exactly the reviewed one: an amount can stay in a text that now withdraws it, so a partial match proves nothing.
// Any other text that mentions money or a service offer reads "See terms", with no figure, until it is reviewed.
//   prices: `from` marks the lowest of several recorded configurations, `upfront` a one-off charge that comes with a
//   recurring price, `note` a condition stated in the text. raas: service offers without a published amount.
//   no_price: texts whose amounts are not a public price for the robot, with the reason.
// List the records whose text changed since the review: node tools/home-prices.mjs
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const REVIEWED = JSON.parse(readFileSync(new URL('./home-prices.json', import.meta.url)));
const SYMBOL = { USD: '$', $: '$', EUR: '€', GBP: '£', CNY: 'CN¥', RMB: 'CN¥', JPY: '¥' };
const CODE = 'USD|EUR|GBP|CNY|RMB|JPY|\\$';
const AMOUNT = new RegExp(`(?:(${CODE})\\s?(\\d[\\d,.]*)|(\\d[\\d,.]*)\\s?(${CODE}))(?:\\s?(K|million)\\b)?`);
// Wider than AMOUNT on purpose: it only decides that an unreviewed text needs "See terms".
const MONEY = /[$€£¥₩]\s?\d|\d\s?[€£¥₩]|\b(?:USD|EUR|GBP|CNY|RMB|JPY|KRW|CHF|euros?|dollars?|yuan|yen)\b/i;
const RAAS = /robots?[- ]as[- ]a[- ]service|\bRaaS\b/i;

export function compactAmount(n) {
  if (n >= 1e6) return `${Math.round(n / 1e5) / 10}M`;
  if (n >= 1e5) return `${Math.round(n / 1e3)}k`;
  if (n >= 1e4) return `${Math.round(n / 100) / 10}k`;
  if (n >= 1e3) return `${Math.round(n / 10) / 100}k`;
  return String(n);
}
export function parseAmount(text) {
  const m = AMOUNT.exec(text);
  if (!m) return null;
  const scale = m[5] === 'million' ? 1e6 : m[5] ? 1e3 : 1;
  return { currency: m[1] ?? m[4], value: Number((m[2] ?? m[3]).replace(/[,.]+$/, '').replaceAll(',', '')) * scale };
}
const shortAmount = (excerpt) => {
  const a = parseAmount(excerpt);
  if (!a) return null;
  const per = /\/month|(?:a|per) month/.test(excerpt) ? '/month' : /per (?:planned )?hour/.test(excerpt) ? '/hour' : '';
  return SYMBOL[a.currency] + compactAmount(a.value) + per;
};

// The label for a record, or null when no public price is recorded.
export function priceLabel(id, text) {
  const s = String(text ?? '');
  const p = REVIEWED.prices[id];
  if (p && s === p.text) {
    const upfront = p.upfront ? ` + ${shortAmount(p.upfront)} upfront` : '';
    return `${p.about ? 'About ' : p.from ? 'From ' : ''}${p.at.map(shortAmount).join(' or ')}${upfront}${p.note ? ` ${p.note}` : ''}`;
  }
  if (REVIEWED.raas[id]?.text === s) return 'RaaS';
  if (REVIEWED.no_price[id]?.text === s) return null;
  return MONEY.test(s) || RAAS.test(s) ? 'See terms' : null;
}

// Records whose text is no longer the reviewed one, or that mention money and were never reviewed.
export function pendingPrices(records) {
  return records.filter((r) => {
    const s = String(r['Price / availability'] ?? '');
    const known = REVIEWED.prices[r.id] ?? REVIEWED.raas[r.id] ?? REVIEWED.no_price[r.id];
    return known ? known.text !== s : priceLabel(r.id, s) === 'See terms';
  }).map((r) => r.id);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { records } = JSON.parse(readFileSync(new URL('../data/humanoids-catalogue.json', import.meta.url)));
  const ids = pendingPrices(records);
  console.log(ids.length ? `Price text to review: ${ids.join(', ')}` : 'Every price text is the reviewed one.');
}
