// Lexical guard of the public Components rows (tools/check-public.mjs, Rule 11): the compilation's import history and
// prompt notes never reach public text. Addresses are left out of the check, because a cited source keeps its real URL
// whatever its host is called; every word outside an address is still checked.
const PRIVATE_NOTE = /\bGrok\b|the query asked|check periodically|manufacturer verified/i;
// An address ends at white space, a quote, an angle bracket or a JSON escape (\n).
const ADDRESS = /https?:\/\/[^\s"'<>\\]+/gi;

// In the JSON text a line break is the two characters \n: without this, the "n" would hide a note that starts a line.
const LINE_ESCAPE = /\\[nrt]/g;

export const privateNotes = (text) => text.replace(ADDRESS, ' ').replace(LINE_ESCAPE, ' ').match(new RegExp(PRIVATE_NOTE.source, 'gi')) ?? [];
