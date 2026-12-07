/* Copyable citations (tools/citation-view.mjs). Fills in the reader's retrieval date (on load and again at each copy)
   and shows explicit Copy buttons.
   It reports "Copied" only when the browser confirms the write (the Clipboard API promise resolves, or the legacy copy
   command returns true). Otherwise the citation stays selected for a manual copy and the message says so. It never
   listens to copy events, never changes what an ordinary selection copies and loads nothing from elsewhere. */
(function () {
  var sections = document.querySelectorAll('section.cite');
  if (!sections.length) return;
  var pad = function (n) { return (n < 10 ? '0' : '') + n; };
  var today = function () { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  // Each citation keeps its server-rendered text as a stable template: the retrieval token is replaced with the local
  // date on load, and again at every Copy, so a page left open past midnight copies the day of the copy.
  var templates = [];
  Array.prototype.forEach.call(document.querySelectorAll('textarea.cite-text[data-retrieval]'), function (ta) {
    var token = ta.getAttribute('data-retrieval');
    if (!token || ta.value.indexOf(token) === -1) return;
    templates.push({ ta: ta, template: ta.value, token: token });
  });
  function refresh(ta) {
    var date = today();
    templates.forEach(function (t) { if (!ta || t.ta === ta) t.ta.value = t.template.split(t.token).join(date); });
  }
  refresh(null);
  function legacyCopy(ta) {
    ta.focus();
    ta.select();
    try { ta.setSelectionRange(0, ta.value.length); } catch (e) { /* not all inputs support it */ }
    try { return document.execCommand ? document.execCommand('copy') === true : false; } catch (e) { return false; }
  }
  function report(section, ok, format, ta) {
    var status = section.querySelector('.cite-status');
    if (!status) return;
    status.classList.toggle('cite-fail', !ok);
    status.textContent = ok
      ? format + ' citation copied to the clipboard.'
      : 'Could not copy automatically. The ' + format + ' citation is selected: press Ctrl+C (or Cmd+C) to copy it.';
    if (!ok) { ta.focus(); ta.select(); }
  }
  function copy(btn) {
    var ta = document.getElementById(btn.getAttribute('data-copy'));
    var section = btn.closest('section.cite');
    var format = btn.getAttribute('data-format') || 'Text';
    if (!ta || !section) return;
    refresh(ta);
    var text = ta.value;
    var clip = navigator.clipboard;
    if (clip && typeof clip.writeText === 'function' && window.isSecureContext) {
      clip.writeText(text).then(function () { report(section, true, format, ta); }, function () { report(section, legacyCopy(ta), format, ta); });
    } else {
      report(section, legacyCopy(ta), format, ta);
    }
  }
  Array.prototype.forEach.call(document.querySelectorAll('button.cite-copy'), function (btn) {
    btn.hidden = false;
    btn.addEventListener('click', function () { copy(btn); });
  });
})();
