import { readFileSync } from 'node:fs';

// Use the same licensed source fonts in Node tests as in the bundled Worker.
const read = (file) => readFileSync(new URL('../../../tools/planner-report/fonts/' + file, import.meta.url));
export default {
  serif: read('InstrumentSerif-Regular.ttf'),
  body: read('InstrumentSans-latin-400.ttf'),
  strong: read('InstrumentSans-latin-600.ttf'),
  mono: read('JetBrainsMono-Regular.ttf'),
};
