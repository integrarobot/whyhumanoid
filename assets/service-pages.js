// Preserve links to the former research-index anchors after /reports/ becomes the paid service entrance.
(() => {
  const data = document.getElementById('research-legacy-hashes');
  if (!data) return;
  if (new URLSearchParams(location.search).has('f')) {
    location.replace('/research/' + location.search + location.hash);
    return;
  }
  if (!location.hash) return;
  let hash;
  try { hash = decodeURIComponent(location.hash.slice(1)); } catch { return; }
  const known = JSON.parse(data.textContent);
  if (Array.isArray(known) && known.includes(hash)) location.replace('/research/' + location.hash);
})();
