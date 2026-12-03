// Bundle the sample's OFL fonts for the Worker, where there is no filesystem.
import { readFileSync, writeFileSync } from 'node:fs';

const files = {
  serif: 'InstrumentSerif-Regular.ttf',
  body: 'InstrumentSans-latin-400.ttf',
  strong: 'InstrumentSans-latin-600.ttf',
  mono: 'JetBrainsMono-Regular.ttf',
};
const fonts = Object.fromEntries(Object.entries(files).map(([role, file]) => [
  role, readFileSync(new URL('fonts/' + file, import.meta.url)).toString('base64'),
]));
const output = new URL('../../server/src/planner/report-fonts.json', import.meta.url);
const serialized = JSON.stringify(fonts, null, 2) + '\n';
if (process.argv.includes('--check')) {
  if (readFileSync(output, 'utf8') !== serialized) throw new Error('Paid report fonts are out of date');
} else {
  writeFileSync(output, serialized);
}
