// Short price labels for the robot cards on the home page (26 Dec 2026). Every label is derived from an amount quoted
// literally in the record's own "Price / availability" text; nothing is converted between currencies or estimated.
// The card always carries that full text (exact amount, currency, date, conditions and seller) next to the label.
//
// PRICES: the reviewed excerpts per catalogue id. `from` marks the lowest of several recorded configurations.
// NO_PRICE: records that mention an amount which is not a public price for the robot, with the reason. If an excerpt
// is no longer in the record, or a record gains an amount nobody has reviewed, the card says "See terms" instead of
// repeating a stale figure.
const SYMBOL = { USD: '$', $: '$', EUR: '€', GBP: '£', CNY: 'CN¥', RMB: 'CN¥', JPY: '¥' };
const CODE = 'USD|EUR|GBP|CNY|RMB|JPY|\\$';
const AMOUNT = new RegExp(`(?:(${CODE})\\s?(\\d[\\d,.]*)|(\\d[\\d,.]*)\\s?(${CODE}))(?:\\s?(K|million)\\b)?`);
const RAAS = /robots?[- ]as[- ]a[- ]service/i;

export const PRICES = {
  1: { at: ['USD 20,000 purchase', 'USD 499/month'] },
  4: { at: ['USD 19,499'] },
  9: { at: ['USD 20,800'] },
  14: { at: ['Used demonstration unit EUR 16,250'], note: 'used' },
  19: { at: ['from USD 5,000 per month'], from: true },
  25: { at: ['USD 6,280 without'], from: true },
  35: { at: ['114,629.28 EUR'] },
  42: { at: ['EUR 47,999 at launch'], note: 'at launch' },
  45: { at: ['From USD 42,000'], from: true },
  51: { at: ['From CNY 158,000 at launch'], from: true, note: 'at launch' },
  53: { at: ['EUR 10,900'], from: true },
  67: { at: ['USD 70,000 (Decrypt, 2025-04)'], note: '(2025)' },
  72: { at: ['full-body 59,950 USD'], note: 'reservation' },
  91: { at: ['EUR 35,823.14'] },
  98: { at: ['USD 249/month'], from: true },
  106: { at: ['Standard 89,900 USD'], from: true },
  116: { at: ['8,949 USD without'], from: true },
  119: { at: ['USD 1,688 full price'] },
  122: { at: ['DEUX USD 29,900'], from: true, note: 'pre-order' },
  123: { at: ['USD 39,990'], note: 'reservation' },
  125: { at: ['EUR 25 per planned hour'], from: true },
  126: { at: ['USD 32,990 Standard'] },
  129: { at: ['USD 3,555'] },
  137: { at: ['USD 9,950'], note: 'reservation' },
  138: { at: ['USD 13.5K for G1 base'] },
  139: { at: ['USD 29,900 for H2'] },
  140: { at: ['USD 25,400 for H2-X'] },
  141: { at: ['From USD 4,900'], from: true },
  142: { at: ['EUR 124,182.12'] },
  148: { at: ['from USD 38,850'], from: true },
  149: { at: ['from EUR 7,500'], from: true },
  150: { at: ['CNY 188,000'] },
  151: { at: ['Basic from CNY 180,000'], from: true },
  158: { at: ['CNY 79,000 Standard'], from: true },
  162: { at: ['USD 80,000 research platform', 'May 2024'], from: true, note: '(2024)' },
  167: { at: ['CNY 328,800 standard version', '2025-06-16'], note: 'at launch' },
  173: { at: ['About JPY 18 million'], about: true },
  190: { at: ['RMB 580,000 (standard)'], from: true, note: 'pre-order' },
  192: { at: ['USD 20,000 DIY kit'], note: 'DIY kit' },
  199: { at: ['From USD 9,999'], from: true },
  208: { at: ['$89,999 sale price'], note: 'reservation' },
  215: { at: ['USD 30,000 base model (company release, 2025)'], note: '(2025)' },
  222: { at: ['CNY 285,800 at launch'], note: 'at launch' },
  223: { at: ['From USD 18,000'], from: true },
  224: { at: ['CNY 49,900 list'] },
  225: { at: ['Edu 29,990 USD'], from: true },
  226: { at: ['Mini 8,990 USD'], from: true },
  227: { at: ['EUR 95,404.19'] },
  228: { at: ['EUR 71,945.29'] },
  229: { at: ['EUR 22,715'] },
  230: { at: ['EDU Pro 8,592.78 EUR'], from: true },
  231: { at: ['EUR 19,100.90'] },
  232: { at: ['51,107.68 EUR'] },
  233: { at: ['117,287.32 EUR'] },
  234: { at: ['EUR 5,726.93'] },
  235: { at: ['EUR 6,639.22'] },
  236: { at: ['EUR 78,333.27'] },
  237: { at: ['EUR 95,528.37'] },
  238: { at: ['EUR 60,182.88'] },
  239: { at: ['EUR 185,943.18'] },
  240: { at: ['EUR 32,002.01'] },
  241: { at: ['EUR 152,797.64'] },
  242: { at: ['EUR 95,528.37'] },
  243: { at: ['EUR 49,669.98'] },
  244: { at: ['EUR 62,093.45'] },
  245: { at: ['EUR 114,629.28'] },
  246: { at: ['EUR 116,979.28'] },
  247: { at: ['From EUR 55,000'], from: true },
  248: { at: ['37,733.71 EUR'] },
  249: { at: ['GBP 1,579.00'], from: true },
  250: { at: ['from 8,350 EUR'], from: true },
  251: { at: ['48,520.82 / 40,434.02 GBP', '40,434.02 GBP'], from: true, pick: 1 },
  252: { at: ['USD 15,000'] },
  253: { at: ['from 499 USD'], from: true },
  261: { at: ['USD 38,890 per robot', 'USD 999 a month'], note: 'pre-order' },
};

export const NO_PRICE = {
  6: ['$300 million', 'Order value, not a unit price'],
  27: ['expectation, not a list price', 'Expected price'],
  30: ['is a target, not an offer', 'Target'],
  31: ['MK1 availability not confirmed', 'Reported lease of a version no longer offered'],
  46: ['Discontinued', 'Discontinued product'],
  47: ['not a confirmed offer', 'Estimated price'],
  63: ['Target price', 'Target'],
  65: ['no single complete-robot price', 'Parts only'],
  70: ['Historical price', 'No current offer'],
  84: ['No open order', 'Announced ceiling'],
  86: ['No verified current retail price', 'Historical estimates'],
  102: ['Not a product for sale', 'Estimated cost'],
  103: ['This estimate', 'Estimate'],
  114: ['does not name Eden I', 'Company-wide rate, model not named'],
  131: ['estimated price', 'Estimate'],
  133: ['essential build parts', 'Parts only'],
  161: ['looks like a placeholder', 'Placeholder'],
};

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
  const known = PRICES[id];
  if (known && known.at.every((x) => s.includes(x))) {
    const parts = (known.pick === undefined ? known.at : [known.at[known.pick]]).map(shortAmount).filter(Boolean);
    return `${known.about ? 'About ' : known.from ? 'From ' : ''}${parts.join(' or ')}${known.note ? ` ${known.note}` : ''}`;
  }
  if (!known && NO_PRICE[id] && s.includes(NO_PRICE[id][0])) return null;
  if (AMOUNT.test(s)) return 'See terms';
  return RAAS.test(s) ? 'RaaS' : null;
}
