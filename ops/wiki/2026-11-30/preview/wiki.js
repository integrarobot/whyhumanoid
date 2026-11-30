const input = document.querySelector('#concept-search');
if (input) {
  const concepts = [...document.querySelectorAll('.concept-card')];
  const status = document.querySelector('#search-status');
  const empty = document.querySelector('.no-results');
  const normalize = value => value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  input.addEventListener('input', () => {
    const terms = normalize(input.value).trim().split(/\s+/).filter(Boolean);
    let visible = 0;
    for (const concept of concepts) {
      const matches = terms.every(term => normalize(concept.dataset.search).includes(term));
      concept.hidden = !matches;
      if (matches) visible++;
    }
    status.textContent = `${visible} ${visible === 1 ? 'concept' : 'concepts'}${terms.length ? ' found' : ''}`;
    empty.hidden = visible !== 0;
  });
}
for (const button of document.querySelectorAll('.print-button')) button.addEventListener('click', () => window.print());
// Native details keep the contents usable without JavaScript; only the initial mobile state changes.
if (window.matchMedia('(max-width: 860px)').matches) {
  for (const contents of document.querySelectorAll('.contents details')) contents.open = false;
}
