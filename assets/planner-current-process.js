// planner-current-process.js
// Current human-process baseline draft for Operation evidence (local preview prototype).
// Standalone browser ES module. No imports, no network, no storage, no model calls, no writes.
// buildCurrentProcessNotes() is pure (no DOM). mountCurrentProcessBaseline() only builds DOM
// inside its host and hands two plain-text notes to the caller's onApplied callback.

export const NOTE_LIMIT = 2000; // Same limit as media source_context / sampling (validateMedia).
export const BASES = Object.freeze(['owner_reported', 'observed', 'not_established']);

export const LABELS = Object.freeze({
  reference: 'Authorised procedure or video reference',
  steps: 'Ordered steps',
  normal: 'Normal execution',
  exception: 'Exception',
  help_point: 'Human help point',
  acceptance_criterion: 'Task-owner accepted-result criterion',
  pilot_demonstration: 'What a robot would need to demonstrate in a pilot',
  not_measured: 'What is not measured',
});

export const BASIS_LABELS = Object.freeze({
  owner_reported: 'Owner-reported / declared (not observed)',
  observed: 'Observed in cited source',
  not_established: 'Not established',
});

export const UNKNOWN_TEXT = 'Unknown (not provided)';
export const DRAFT_NOTICE = 'CURRENT HUMAN-PROCESS DRAFT. Not training data, not robot validation and not a safety assessment. Nothing has been measured by completing this form.';
export const FICTION_NOTICE = 'FICTIONAL EXAMPLE. Invented, non-sensitive content. No real recording, observation, customer, supplier or deployment is implied.';
const ALWAYS_NOT_MEASURED = 'Not measured by this draft in any case: timing, rates, forces and robot performance.';
const STATUS_WORDS = Object.freeze({
  declared: 'declared by the task owner (not observed)',
  observed: 'observed in cited source',
  unknown: 'unknown / not established',
});

const deepFreeze = o => { for (const v of Object.values(o)) if (v && typeof v === 'object') deepFreeze(v); return Object.freeze(o); };

// Clearly fictional, non-sensitive example. Loading it never ticks the authorisation box,
// never applies and never writes anything.
export const FICTIONAL_EXAMPLE = deepFreeze({
  example: true,
  authorised: false,
  reference: 'Fictional example only: "Blue block to outlined tray", a practice scenario invented for this planner. No real procedure document or video exists.',
  steps: [
    'Take the blue block from the pickup position.',
    'Move it to the tray.',
    'Place it fully inside the tray outline.',
    'Give the completion signal.',
  ],
  normal: {
    basis: 'owner_reported',
    text: 'One normal run, as described by the fictional task owner: the blue block is at the pickup position; the person picks it up, places it inside the outlined tray and gives the completion signal.',
    locator: '',
  },
  exception: {
    basis: 'owner_reported',
    text: 'One exception, as described by the fictional task owner: the part is outside the pickup position, so a person repositions it before the task continues.',
    locator: '',
  },
  help_point: 'When the part is outside the pickup position, a person repositions it.',
  acceptance_criterion: 'Exactly one correct block (the blue block) is inside the tray outline. This is checked separately from the completion signal; a completion signal alone is not acceptance.',
  pilot_demonstration: 'Meet the same criterion (exactly one correct block inside the outline, checked separately from the completion signal) and record when help is needed, including the exception where the part is outside the pickup position.',
  not_measured: 'Timing, rates, forces and robot performance are not measured. No recording was made and nothing was observed.',
});

const EXTRA_LABELS = { normal_basis: 'Normal execution basis', exception_basis: 'Exception basis', normal_locator: 'Normal execution source locator', exception_locator: 'Exception source locator', authorised: 'Authorisation' };
const labelOf = f => LABELS[f] || EXTRA_LABELS[f] || f;

/**
 * Build the two plain-text source notes from a draft. Pure: no DOM, no I/O.
 * draft: { reference, authorised, steps (string, one per line, or string[]),
 *          normal: {text, basis, locator}, exception: {text, basis, locator},
 *          help_point, acceptance_criterion, pilot_demonstration, not_measured, example }
 * Returns { ok, errors:[{field,message}], source_context, sampling, lengths, limit,
 *           provenance:{normal,exception}, unknown:[labels], example }.
 * When ok is false the notes are returned for preview only and must not be applied.
 * Nothing is ever truncated; over-limit notes are an error.
 */
export function buildCurrentProcessNotes(draft) {
  const errors = [];
  const fail = (field, message) => { errors.push({ field, message }); };
  const isObj = draft !== null && typeof draft === 'object' && !Array.isArray(draft);
  if (!isObj) fail('draft', 'The draft is missing or malformed.');
  const d = isObj ? draft : {};
  const example = d.example === true;

  const plain = (value, field) => {
    if (value === undefined || value === null) return '';
    if (typeof value !== 'string') { fail(field, `${labelOf(field)} must be plain text.`); return ''; }
    return value.replace(/\r\n?/g, '\n').trim();
  };

  const reference = plain(d.reference, 'reference');
  if (!reference) fail('reference', 'Enter the authorised procedure or video reference.');
  if (d.authorised !== true) fail('authorised', 'Confirm that you are authorised to use the referenced procedure or video.');

  let steps = [];
  if (Array.isArray(d.steps)) {
    for (const s of d.steps) steps.push(...plain(s, 'steps').split('\n'));
  } else steps = plain(d.steps, 'steps').split('\n');
  steps = steps.map(s => s.trim()).filter(Boolean);

  const section = key => {
    const raw = d[key] === undefined || d[key] === null ? {} : d[key];
    if (typeof raw !== 'object' || Array.isArray(raw)) {
      fail(key, `${LABELS[key]} must have a description, a basis and an optional locator.`);
      return { key, text: '', basis: 'not_established', locator: '', status: 'unknown' };
    }
    const text = plain(raw.text, key);
    const locator = plain(raw.locator, `${key}_locator`);
    let basis = raw.basis === undefined || raw.basis === null || raw.basis === '' ? 'owner_reported' : raw.basis;
    if (!BASES.includes(basis)) {
      fail(`${key}_basis`, `${LABELS[key]}: choose owner-reported, observed in cited source, or not established.`);
      basis = 'not_established';
    }
    if (basis === 'observed') {
      if (!locator) fail(`${key}_locator`, `${LABELS[key]}: "observed in cited source" needs a source locator (for example the file name and time, or the document page). Otherwise choose owner-reported or not established.`);
      if (!text) fail(key, `${LABELS[key]}: describe what was observed, or choose another basis.`);
      if (example) fail(`${key}_basis`, `${LABELS[key]}: fictional example content cannot be marked as observed.`);
    }
    const status = !text ? 'unknown' : basis === 'observed' ? 'observed' : basis === 'owner_reported' ? 'declared' : 'unknown';
    return { key, text, basis, locator, status };
  };
  const normal = section('normal');
  const exception = section('exception');
  const help = plain(d.help_point, 'help_point');
  const acceptance = plain(d.acceptance_criterion, 'acceptance_criterion');
  const pilot = plain(d.pilot_demonstration, 'pilot_demonstration');
  const notMeasured = plain(d.not_measured, 'not_measured');

  // Labels always start at column 0; continuation lines of free text are indented,
  // so typed text cannot impersonate a label or a basis line.
  const block = (label, value) => {
    if (!value) return `${label}: ${UNKNOWN_TEXT}`;
    const [first, ...rest] = value.split('\n');
    return [`${label}: ${first}`, ...rest.map(line => `  ${line}`)].join('\n');
  };
  const sectionLines = s => {
    const L = LABELS[s.key];
    const out = [block(L, s.text), `${L} basis: ${s.text ? BASIS_LABELS[s.basis] : 'Not established (no description provided)'}`];
    if (s.locator) out.push(block(s.basis === 'observed' && s.text ? `${L} source locator` : `${L} locator (noted only; not an observation basis)`, s.locator));
    return out;
  };

  const unknown = [];
  if (!reference) unknown.push(LABELS.reference);
  if (!steps.length) unknown.push(LABELS.steps);
  for (const s of [normal, exception]) {
    if (!s.text) unknown.push(LABELS[s.key]);
    else if (s.status === 'unknown') unknown.push(`${LABELS[s.key]} basis`);
  }
  if (!help) unknown.push(LABELS.help_point);
  if (!acceptance) unknown.push(LABELS.acceptance_criterion);
  if (!pilot) unknown.push(LABELS.pilot_demonstration);
  if (!notMeasured) unknown.push(LABELS.not_measured);

  const head = example ? [DRAFT_NOTICE, FICTION_NOTICE] : [DRAFT_NOTICE];
  const source_context = [
    ...head,
    block(`${LABELS.reference} (${d.authorised === true ? 'authorisation confirmed by the user' : 'authorisation NOT confirmed'})`, reference),
    steps.length ? [`${LABELS.steps}:`, ...steps.map((s, i) => `  ${i + 1}. ${s}`)].join('\n') : `${LABELS.steps}: ${UNKNOWN_TEXT}`,
    ...sectionLines(normal),
    ...sectionLines(exception),
    block(LABELS.help_point, help),
  ].join('\n');
  const sampling = [
    ...head,
    `Provenance: normal execution ${STATUS_WORDS[normal.status]}; exception ${STATUS_WORDS[exception.status]}.`,
    block(`${LABELS.acceptance_criterion} (a criterion to check, not an accepted robot result)`, acceptance),
    block(`${LABELS.pilot_demonstration} (still to be shown; not demonstrated)`, pilot),
    block(LABELS.not_measured, notMeasured),
    ALWAYS_NOT_MEASURED,
    `Unknown or not provided: ${unknown.length ? unknown.join('; ') : 'none listed'}.`,
  ].join('\n');

  if (source_context.length > NOTE_LIMIT) fail('source_context', `The recording context note would be ${source_context.length} characters; the limit is ${NOTE_LIMIT}. Shorten the reference, steps, normal execution, exception or help point. Nothing is truncated.`);
  if (sampling.length > NOTE_LIMIT) fail('sampling', `The sample coverage note would be ${sampling.length} characters; the limit is ${NOTE_LIMIT}. Shorten the criterion, pilot demonstration or not-measured text. Nothing is truncated.`);

  return {
    ok: errors.length === 0,
    errors,
    source_context,
    sampling,
    lengths: { source_context: source_context.length, sampling: sampling.length },
    limit: NOTE_LIMIT,
    provenance: { normal: normal.status, exception: exception.status },
    unknown,
    example,
  };
}

let mountCount = 0;

/**
 * Mount the draft form into host. Returns destroy() (also available as destroy.destroy()).
 * options.sourceContext / options.sampling: getter functions (preferred) or strings giving the
 *   CURRENT values of the unsaved source form fields, read at apply time.
 * options.onApplied({source_context, sampling, provenance, example}): called only after the user
 *   presses Apply, validation passes and any replacement is confirmed. Return false to decline.
 * options.confirmReplace({current, next}): optional; must resolve to true to allow replacing
 *   nonempty target fields. Without it, an inline two-step confirmation is shown.
 */
export function mountCurrentProcessBaseline(host, options = {}) {
  if (!host || typeof host.append !== 'function' || !host.ownerDocument) throw new TypeError('mountCurrentProcessBaseline needs a host element.');
  const { sourceContext, sampling, onApplied, confirmReplace } = options || {};
  const doc = host.ownerDocument;
  const id = `pcp${++mountCount}`;
  const ac = new AbortController();
  const listen = (node, type, fn) => node.addEventListener(type, fn, { signal: ac.signal });
  let destroyed = false, example = false, busy = false, attempted = false, pending = null, asked = false;

  const make = (tag, attrs = {}, text) => {
    const node = doc.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) if (v !== false && v != null) node.setAttribute(k, v === true ? '' : String(v));
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const controls = {};
  const field = (key, labelText, { multiline = true, hint = '', rows = 3 } = {}) => {
    const control = multiline
      ? make('textarea', { id: `${id}-${key}`, name: key, rows })
      : make('input', { id: `${id}-${key}`, name: key, type: 'text', autocomplete: 'off', spellcheck: 'true' });
    control.style.width = '100%'; control.style.boxSizing = 'border-box';
    const label = make('label', {}, labelText);
    if (hint) {
      const h = make('span', { id: `${id}-${key}-hint`, class: 'rel-note' }, hint);
      h.style.display = 'block';
      label.append(h);
      control.setAttribute('aria-describedby', h.id);
    }
    label.append(control);
    controls[key] = control;
    return label;
  };
  const basisField = key => {
    const select = make('select', { id: `${id}-${key}_basis`, name: `${key}_basis` });
    select.append(
      make('option', { value: 'owner_reported' }, 'Declared by task owner'),
      make('option', { value: 'observed' }, 'Observed in cited source'),
      make('option', { value: 'not_established' }, 'Not established'),
    );
    controls[`${key}_basis`] = select;
    const label = make('label', {}, `${LABELS[key]} basis`);
    label.append(select);
    return label;
  };
  const group = (key, hint) => {
    const fs = make('fieldset');
    fs.style.minWidth = '0'; fs.style.maxWidth = '100%';
    fs.append(
      make('legend', {}, LABELS[key]),
      field(key, `${LABELS[key]}: description`, { hint }),
      basisField(key),
      field(`${key}_locator`, `${LABELS[key]}: source locator`, { multiline: false, hint: 'Required only for "observed": file or document name plus time, page or section. Plain text; nothing is opened or fetched.' }),
    );
    return fs;
  };

  const root = make('section', { class: 'panel', 'aria-labelledby': `${id}-title`, 'data-current-process': 'draft' });
  root.style.maxWidth = '100%'; root.style.boxSizing = 'border-box';
  const intro = make('p', { class: 'rel-note' }, 'This is a current human-process draft, not training data, robot validation or a safety assessment. Nothing has been measured by completing this form. Nothing here is saved, uploaded or sent. "Apply" only copies two plain-text notes into the unsaved source form; you still review and register the source yourself.');
  const exampleNote = make('p', { class: 'rel-note', id: `${id}-example` }, 'This draft contains fictional example content, and both notes will be labelled as fictional. Choose "Clear draft" to start a real one.');
  exampleNote.hidden = true;

  const form = make('form', { class: 'pl-form', novalidate: true, 'aria-labelledby': `${id}-title` });
  const auth = make('input', { type: 'checkbox', id: `${id}-authorised`, name: 'authorised' });
  controls.authorised = auth;
  const authLabel = make('label');
  authLabel.append(auth, doc.createTextNode(' I am authorised to use the referenced procedure or video, and this draft contains no personal or confidential information.'));

  const summary = make('p', { id: `${id}-summary`, class: 'lbl' });
  const counts = make('p', { id: `${id}-counts`, class: 'rel-note' });
  const errorBox = make('div', { id: `${id}-errors`, tabindex: '-1' });
  errorBox.hidden = true;
  const preview = make('details');
  preview.append(make('summary', {}, 'Preview the two source notes (plain text)'));
  const pre = title => {
    const p = make('pre', { tabindex: '0', 'aria-label': title });
    Object.assign(p.style, { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', maxWidth: '100%', margin: '4px 0 12px' });
    preview.append(make('p', { class: 'lbl' }, title), p);
    return p;
  };
  const previewContext = pre('Recording context note');
  const previewSampling = pre('Sample coverage and omissions note');

  const row = make('div', { class: 'row' });
  row.style.flexWrap = 'wrap'; row.style.gap = '8px';
  const applyBtn = make('button', { type: 'button', class: 'btn' }, 'Apply to unsaved source form');
  const exampleBtn = make('button', { type: 'button', class: 'btn ghost' }, 'Replace draft with fictional example');
  const clearBtn = make('button', { type: 'button', class: 'btn ghost' }, 'Clear draft');
  row.append(applyBtn, exampleBtn, clearBtn);

  const confirmBox = make('div', { role: 'group', 'aria-labelledby': `${id}-confirm` });
  confirmBox.hidden = true;
  const confirmText = make('p', { id: `${id}-confirm` });
  const yesBtn = make('button', { type: 'button', class: 'btn' }, 'Confirm');
  const noBtn = make('button', { type: 'button', class: 'btn ghost' }, 'Cancel');
  const confirmRow = make('div', { class: 'row' });
  confirmRow.style.flexWrap = 'wrap'; confirmRow.style.gap = '8px';
  confirmRow.append(yesBtn, noBtn);
  confirmBox.append(confirmText, confirmRow);

  const status = make('div', { role: 'status', 'aria-live': 'polite' });

  form.append(
    field('reference', `${LABELS.reference} (plain text)`, { multiline: false, hint: 'Name or identifier of the procedure document or video you may use. Links are not opened.' }),
    field('steps', LABELS.steps, { hint: 'One step per line, in order.', rows: 4 }),
    group('normal', 'How a person normally does the task today.'),
    group('exception', 'One exception and how it is handled today.'),
    field('help_point', LABELS.help_point, { hint: 'Where a person currently steps in to help.' }),
    field('acceptance_criterion', LABELS.acceptance_criterion, { hint: 'How the task owner decides a result is accepted. This is a criterion, not an accepted robot result.' }),
    field('pilot_demonstration', LABELS.pilot_demonstration, { hint: 'A question for a future pilot. Nothing is demonstrated here.' }),
    field('not_measured', LABELS.not_measured),
    authLabel, summary, counts, errorBox, preview, row, confirmBox,
  );
  root.append(make('h4', { id: `${id}-title` }, 'Current process baseline (draft)'), intro, exampleNote, form, status);
  host.append(root);

  const say = t => { if (!destroyed) status.textContent = t; };
  const val = k => controls[k].value;
  const read = () => ({
    example,
    authorised: auth.checked,
    reference: val('reference'),
    steps: val('steps'),
    normal: { text: val('normal'), basis: val('normal_basis'), locator: val('normal_locator') },
    exception: { text: val('exception'), basis: val('exception_basis'), locator: val('exception_locator') },
    help_point: val('help_point'),
    acceptance_criterion: val('acceptance_criterion'),
    pilot_demonstration: val('pilot_demonstration'),
    not_measured: val('not_measured'),
  });
  const fill = draft => {
    for (const k of ['reference', 'help_point', 'acceptance_criterion', 'pilot_demonstration', 'not_measured']) controls[k].value = draft[k] || '';
    controls.steps.value = Array.isArray(draft.steps) ? draft.steps.join('\n') : draft.steps || '';
    for (const k of ['normal', 'exception']) {
      const s = draft[k] || {};
      controls[k].value = s.text || '';
      controls[`${k}_basis`].value = BASES.includes(s.basis) ? s.basis : 'owner_reported';
      controls[`${k}_locator`].value = s.locator || '';
    }
    auth.checked = draft.authorised === true;
  };
  const isBlank = () => !auth.checked && Object.entries(controls).every(([k, c]) =>
    k === 'authorised' || (k.endsWith('_basis') ? c.value === 'owner_reported' : !c.value.trim()));

  const showErrors = r => {
    for (const c of Object.values(controls)) c.removeAttribute('aria-invalid');
    errorBox.replaceChildren();
    if (r.ok) { errorBox.hidden = true; return; }
    const ul = make('ul');
    for (const e of r.errors) { ul.append(make('li', {}, e.message)); controls[e.field]?.setAttribute('aria-invalid', 'true'); }
    errorBox.append(make('p', {}, 'Fix these before applying:'), ul);
    errorBox.hidden = false;
  };
  const update = () => {
    const r = buildCurrentProcessNotes(read());
    summary.textContent = `Provenance now: normal execution ${STATUS_WORDS[r.provenance.normal]}; exception ${STATUS_WORDS[r.provenance.exception]}.`;
    const c = n => `${n} of ${NOTE_LIMIT} characters${n > NOTE_LIMIT ? ' (over the limit)' : ''}`;
    counts.textContent = `Recording context note: ${c(r.lengths.source_context)}. Sample coverage note: ${c(r.lengths.sampling)}.`;
    previewContext.textContent = r.source_context;
    previewSampling.textContent = r.sampling;
    exampleNote.hidden = !example;
    for (const k of ['normal', 'exception']) {
      if (controls[`${k}_basis`].value === 'observed') controls[`${k}_locator`].setAttribute('aria-required', 'true');
      else controls[`${k}_locator`].removeAttribute('aria-required');
    }
    if (attempted) showErrors(r);
    return r;
  };

  const settle = ok => { if (pending) pending(ok); };
  const ask = (message, confirmLabel) => {
    settle(false);
    asked = true;
    confirmText.textContent = message;
    yesBtn.textContent = confirmLabel;
    confirmBox.hidden = false;
    yesBtn.focus();
    return new Promise(resolve => { pending = ok => { pending = null; confirmBox.hidden = true; resolve(ok === true); }; });
  };
  const readTarget = t => {
    try { const v = typeof t === 'function' ? t() : t; return v == null ? '' : String(v); } catch { return null; }
  };
  const setDisabled = on => { for (const b of [applyBtn, exampleBtn, clearBtn]) b.disabled = on; };
  const run = async (button, action) => {
    if (busy || destroyed) return;
    busy = true; asked = false; setDisabled(true);
    let focusTarget = null;
    try { focusTarget = await action(); } catch { say('Something went wrong. Nothing was applied or saved.'); }
    finally {
      if (!destroyed) {
        busy = false; setDisabled(false);
        const target = focusTarget || (asked ? button : null);
        if (target && typeof target.focus === 'function') target.focus();
      }
    }
  };

  const apply = async () => {
    attempted = true;
    const r = update();
    if (!r.ok) {
      say(`Not applied: ${r.errors.length} issue(s) to fix. The source form is unchanged.`);
      return r.errors.map(e => controls[e.field]).find(Boolean) || errorBox;
    }
    if (typeof onApplied !== 'function') { say('Not applied: no source form is connected.'); return null; }
    const current = { source_context: readTarget(sourceContext), sampling: readTarget(sampling) };
    if (current.source_context === null || current.sampling === null) { say('Not applied: the source form could not be read. It is unchanged.'); return null; }
    if (current.source_context === r.source_context && current.sampling === r.sampling) { say('The source form already contains these notes. Nothing changed.'); return null; }
    if (current.source_context.trim() || current.sampling.trim()) {
      const next = { source_context: r.source_context, sampling: r.sampling };
      const ok = typeof confirmReplace === 'function'
        ? await Promise.resolve().then(() => confirmReplace({ current: { ...current }, next })).catch(() => false)
        : await ask('The source form already has unsaved recording context or sample coverage text. Replace both fields with these notes? Their current text will be lost.', 'Replace unsaved source text');
      if (destroyed) return null;
      if (ok !== true) { say('Not applied. The source form is unchanged.'); return null; }
      const again = buildCurrentProcessNotes(read());
      if (!again.ok || again.source_context !== r.source_context || again.sampling !== r.sampling) { say('The draft changed while you were confirming. Nothing was applied; choose Apply again.'); return null; }
      if (readTarget(sourceContext) !== current.source_context || readTarget(sampling) !== current.sampling) { say('The source form changed while you were confirming. Nothing was applied; choose Apply again.'); return null; }
    }
    let accepted;
    try {
      accepted = await onApplied({ source_context: r.source_context, sampling: r.sampling, provenance: { ...r.provenance }, example: r.example });
    } catch {
      if (!destroyed) say('Not applied: the source form could not be updated. Nothing was saved.');
      return null;
    }
    if (destroyed) return null;
    say(accepted === false
      ? 'Not applied: the source form declined the notes (for example, a saved source is selected). Nothing was changed or saved.'
      : 'Copied into the unsaved source form. Nothing has been saved or registered. Review both fields there before registering the source.');
    return null;
  };
  const loadExample = async () => {
    if (!isBlank() && !(await ask('Replace the whole current draft with the fictional example? Your current draft text will be lost.', 'Replace draft with example'))) {
      if (!destroyed) say('Draft unchanged.');
      return null;
    }
    if (destroyed) return null;
    fill(FICTIONAL_EXAMPLE); example = true; attempted = false; errorBox.hidden = true; update();
    say('Fictional example loaded into this draft only. Nothing was applied or saved. It is declared by a fictional task owner, not observed.');
    return controls.reference;
  };
  const clearDraft = async () => {
    if (!isBlank() && !(await ask('Clear the whole draft? Its text will be lost. The source form is not changed.', 'Clear draft'))) {
      if (!destroyed) say('Draft unchanged.');
      return null;
    }
    if (destroyed) return null;
    fill({}); example = false; attempted = false; update(); showErrors({ ok: true });
    say('Draft cleared. The source form is unchanged.');
    return controls.reference;
  };

  listen(form, 'submit', e => e.preventDefault()); // Enter never applies; only the Apply button does.
  listen(form, 'input', update);
  listen(form, 'change', update);
  listen(applyBtn, 'click', () => run(applyBtn, apply));
  listen(exampleBtn, 'click', () => run(exampleBtn, loadExample));
  listen(clearBtn, 'click', () => run(clearBtn, clearDraft));
  listen(yesBtn, 'click', () => settle(true));
  listen(noBtn, 'click', () => settle(false));
  listen(confirmBox, 'keydown', e => { if (e.key === 'Escape') { e.preventDefault(); settle(false); } });

  fill({});
  update();
  say('Draft ready. Nothing here is saved or sent.');

  const destroy = () => {
    if (destroyed) return;
    destroyed = true;
    if (pending) pending(false);
    ac.abort();
    root.remove();
  };
  destroy.destroy = destroy;
  return destroy;
}
