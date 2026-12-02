// Reviewed presentation rewrites. Source records remain intact; unknown editorial wording fails the publication guard.
const REWRITES = [
  ['Do not infer customer deployments from laboratory articles without supply/integration attribution.', 'Laboratory articles without supply or integration attribution do not establish customer deployments.'],
  ['Do not record as raised or add to totals.', 'The amount was under negotiation, rather than capital raised.'],
  ['Do not retain USD 81M without a dated exchange rate.', 'Reported in EUR; no dated USD conversion is established.'],
  ['Do not add to a total without checking overlap', 'Overlap between the reported rounds has not been established'],
  ['Do not sum as audited total.', 'An audited funding total is not established.'],
  ['Do not infer current Digit generation, unrestricted human co-working or universal task capability.', 'The evidence does not establish the Digit generation, unrestricted work alongside people or capability across tasks.'],
  ['The master does not specify the generation', 'The robot generation is not specified'],
  ['Exact LUS generation remains unspecified in the master.', 'The exact LUS generation remains unspecified.'],
  ['Exact master generation requires confirmation.', 'The exact generation requires confirmation.'],
  ['master identifies Isaac without generation', 'the record identifies Isaac without a generation'],
  ['master says only Isaac, so generation caveat required.', 'the record names Isaac without establishing a generation.'],
  ['locomotion not established in this sheet', 'locomotion not established by the available evidence'],
  ['Do not assume humanoid form or mobility.', 'Humanoid form and mobility are not established.'],
  ['Do not transfer bipedal prototype mobility to this unresolved generation.', 'Bipedal prototype mobility is not established for this generation.'],
  ["Do not transfer H1-2's 21 kg peak / 7 kg rated payload to H1", "H1-2's 21 kg peak / 7 kg rated payload does not establish H1 payload"],
  ['Do not carry over KAPEX specifications.', 'KAPEX specifications do not establish CLOiD specifications.'],
  ['Do not transfer H2 values', 'H2 specifications do not establish this model’s specifications'],
  ['do not automatically attribute to gen 3', 'generation 3 attribution is not established'],
  ['HTML extraction shows zero-valued counters: do not use as specifications', 'The available page extraction contains zero-valued counters; specifications remain unverified'],
  ['Do not equate 24/7 wording with battery endurance or unattended public operation', 'The 24/7 claim does not establish battery endurance or unattended public operation'],
];
export function publicText(value) {
  if (typeof value !== 'string') return value;
  if (/^(?:Not identified in supplied excerpt|No URL in the sheet)$/i.test(value.trim())) return null;
  let text = value;
  for (const [from, to] of REWRITES) text = text.replaceAll(from, to);
  text = text.replace(/\s*\|\s*sheet convention EXCHANGE:TICKER \(formatting only\)/g, '');
  return text;
}
export function publicRecord(record) {
  const out = Object.fromEntries(Object.entries(record).map(([field, value]) => [field, publicText(value)]));
  // 1X publishes 5 ft 6 in and 66 lb. Exact unit conversion does not add measurement precision.
  if (record.Lab === '1X' && /^NEO \(Home Robot\)$/.test(record.Robot ?? '')) {
    if (out['Height (cm)'] === '167.64') out['Height (cm)'] = '~168 (5 ft 6 in; rounded conversion)';
    if (out['Weight (kg)'] === '29.94') out['Weight (kg)'] = '~30 (66 lb; rounded conversion)';
  }
  return out;
}

// Match editorial language, rather than safety advice or genuine product specification sheets.
export const PUBLIC_TEXT_RULES = [
  ['editor instruction', /\bdo not (?:record|retain|infer|sum|add to (?:a )?total|transfer|carry over|assume)\b/i],
  ['internal source placeholder', /supplied excerpt|no URL in the sheet|not recorded in the sheet/i],
  ['internal data reference', /\b(?:the master|master generation|sheet convention|workbook copy|empty in the sheet)\b/i],
  ['internal metric label', /legacy payload|legacy runtime|legacy claims/i],
  ['Spanish interface text', /\b(?:sin datos|no disponible|fuente no|ver todos|de un vistazo|datos del libro)\b|\d+de \d+/i],
];
