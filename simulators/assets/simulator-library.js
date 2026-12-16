// Progressive enhancement: every profile and launch link remains usable without this module.
const library = document.querySelector('.simulator-library');
if (library) {
  const cards = [...library.querySelectorAll('[data-simulator]')];
  const search = library.querySelector('[data-library-search]');
  const buttons = [...library.querySelectorAll('[data-library-filter]')];
  const normalize = (text) => text.normalize('NFKD').replace(/\p{Diacritic}/gu, '').toLowerCase();
  const text = new Map(cards.map((card) => [card, normalize(card.textContent)]));
  const role = library.querySelector('[data-library-role]');
  let mode = 'all';
  function filter() {
    const words = normalize(search.value).trim().split(/\s+/).filter(Boolean);
    for (const card of cards) card.hidden = !(mode === 'all' || card.dataset.access === mode) || (role?.value && !card.dataset.roles?.split(' ').includes(role.value)) || !words.every((word) => text.get(card).includes(word));
    const count = cards.filter((card) => !card.hidden).length;
    library.querySelector('[data-library-count]').textContent = `${count} of ${cards.length} simulators shown`;
    library.querySelector('[data-library-empty]').hidden = count !== 0;
    buttons.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.libraryFilter === mode)));
  }
  for (const button of buttons) button.addEventListener('click', () => { mode = button.dataset.libraryFilter; filter(); });
  search.addEventListener('input', filter);
  role?.addEventListener('change', filter);
  library.querySelector('[data-library-reset]').addEventListener('click', () => { search.value = ''; if (role) role.value = ''; mode = 'all'; filter(); search.focus(); });
  library.querySelector('[data-library-tools]').hidden = false;
}

function deferLab(root, modules) {
  const details = root?.closest('details');
  if (!details) return;
  let loaded = false, pending;
  const start = () => {
    if (!details.open || loaded || pending) return;
    // Keep only the experiment the visitor is using actively integrating physics.
    const walking = document.querySelector('[data-loco-run][aria-pressed="true"]');
    walking?.click();
    pending = Promise.all(modules.map((module) => import(module))).then(() => { loaded = true; }).catch(() => {
      let notice = details.querySelector('[data-lab-load-error]');
      if (!notice) {
        notice = document.createElement('p'); notice.dataset.labLoadError = ''; notice.setAttribute('role', 'alert');
        notice.append('This lab could not load. Check your connection, then ', Object.assign(document.createElement('button'), { type: 'button', textContent: 'Retry' }));
        notice.querySelector('button').addEventListener('click', () => { notice.remove(); start(); });
        details.prepend(notice);
      }
    }).finally(() => { pending = null; });
  };
  details.addEventListener('toggle', () => {
    start();
    if (!details.open) {
      if (root.physicalLab?.state === 'running') root.querySelector('[data-phy-pause]')?.click();
      const taskPause = root.querySelector('[data-task-pause]');
      if (taskPause && /running|replaying/.test(root.querySelector('[data-task-status]')?.textContent ?? '')) taskPause.click();
    }
  });
  start();
}

deferLab(document.querySelector('[data-physical-lab]'), ['./simulator-physical-lab.js?v=3.0.0']);
deferLab(document.querySelector('[data-task-lab]'), ['./task-lab.js?v=3.0.0', './task-engine-picker.js', './task-native.js']);

function openTarget() {
  let id;
  try { id = decodeURIComponent(location.hash.slice(1)); } catch { return; }
  const params = new URLSearchParams(location.search);
  if (!id && ['physical_engine', 'physical_model', 'physical_task'].some((key) => params.has(key))) id = 'task-lab';
  const target = document.getElementById(id);
  if (!target) return;
  for (let node = target; node; node = node.parentElement) if (node.tagName === 'DETAILS') node.open = true;
  // Fragment navigation happens before a closed details element has layout.
  requestAnimationFrame(() => target.scrollIntoView({ block: 'start' }));
}
window.addEventListener('hashchange', openTarget);
openTarget();
