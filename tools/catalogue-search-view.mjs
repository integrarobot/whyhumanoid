// One catalogue form, independent of each page's local filters. The app already
// accepts a native GET /app/?q= and shows the matching results first.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const asset = name => {
  const path = '/assets/catalogue-search.' + name;
  return path + '?v=' + createHash('sha256').update(readFileSync(new URL('..' + path, import.meta.url))).digest('hex').slice(0, 10);
};
export const searchScript = `<script src="${asset('js')}" defer></script>`;
export const contentSearchHead = `<link rel="stylesheet" href="${asset('css')}">\n${searchScript}`;

export function catalogueSearch({ lang = 'en', home = false } = {}) {
  const es = lang === 'es';
  const id = home ? 'q' : 'wh-catalogue-q';
  const label = es ? 'Buscar en todo el catálogo' : 'Search every category';
  const submit = es ? 'Buscar' : 'Search';
  const placeholder = es ? 'Modelo, fabricante o tarea' : 'Model, maker, or task';
  return `<form ${home ? 'class="search" id="home-search"' : 'id="wh-catalogue-search"'} role="search" action="/app/" method="get" aria-label="${label}">
  ${home ? '<label class="lbl" for="q">Search</label>\n  ' : ''}<div class="search-row">
    <div class="field">
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="5.2" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M11 11l3.6 3.6" stroke="currentColor" stroke-width="1.3"/></svg>
      <input id="${id}" name="q" type="search"${home ? '' : ` aria-label="${label}"`} required maxlength="200" autocomplete="off" spellcheck="false" enterkeyhint="search" placeholder="${placeholder}">
      <button class="clear" id="${id}-clear" type="button" aria-label="${es ? 'Borrar búsqueda' : 'Clear search'}" hidden>${es ? 'Borrar' : 'Clear'}</button>
      <span class="kbd" aria-hidden="true">/</span>
    </div>
    <button class="btn primary" type="submit">${submit}</button>
  </div>
</form>`;
}
