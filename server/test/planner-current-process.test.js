// node:test suite for the pure builder in planner-current-process.js.
// Expectations are written from the brief (spec-level strings and rules), not by re-running the builder's logic.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCurrentProcessNotes, FICTIONAL_EXAMPLE, NOTE_LIMIT } from '../../assets/planner-current-process.js';

const valid = (extra = {}) => ({ reference: 'Packing procedure, revision C (internal document)', authorised: true, ...extra });
const fieldsOf = r => r.errors.map(e => e.field);
const both = r => `${r.source_context}\n${r.sampling}`;
const authorisedExample = () => ({ ...structuredClone(FICTIONAL_EXAMPLE), authorised: true });

test('provenance: declared and observed bases are encoded and kept distinct', () => {
  const r = buildCurrentProcessNotes(valid({
    normal: { text: 'Operator places the part in the fixture.', basis: 'owner_reported' },
    exception: { text: 'Part jams; operator clears it.', basis: 'observed', locator: 'line-video.mp4, from the second minute' },
  }));
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  assert.deepEqual(r.provenance, { normal: 'declared', exception: 'observed' });
  assert.match(r.source_context, /^Normal execution basis: Owner-reported \/ declared \(not observed\)$/m);
  assert.match(r.source_context, /^Exception basis: Observed in cited source$/m);
  assert.match(r.source_context, /^Exception source locator: line-video\.mp4, from the second minute$/m);
  assert.match(r.sampling, /normal execution declared by the task owner \(not observed\); exception observed in cited source/);
  assert.ok(r.source_context.startsWith('CURRENT HUMAN-PROCESS DRAFT. Not training data, not robot validation and not a safety assessment. Nothing has been measured by completing this form.'));
  assert.ok(r.sampling.startsWith('CURRENT HUMAN-PROCESS DRAFT.'));
});

test('basis defaults to owner-reported and an explicit "not established" stays unknown', () => {
  const r = buildCurrentProcessNotes(valid({ normal: { text: 'Done by hand.' }, exception: { text: 'Sometimes skipped.', basis: 'not_established' } }));
  assert.equal(r.ok, true);
  assert.deepEqual(r.provenance, { normal: 'declared', exception: 'unknown' });
  assert.match(r.source_context, /^Exception basis: Not established$/m);
  assert.ok(r.unknown.includes('Exception basis'));
});

test('observed without a source locator is rejected, not silently accepted', () => {
  for (const locator of [undefined, '', '   \n  ']) {
    const r = buildCurrentProcessNotes(valid({ normal: { text: 'Seen on video.', basis: 'observed', locator } }));
    assert.equal(r.ok, false);
    assert.ok(fieldsOf(r).includes('normal_locator'));
  }
  const empty = buildCurrentProcessNotes(valid({ exception: { text: '', basis: 'observed', locator: 'clip.mp4' } }));
  assert.equal(empty.ok, false);
  assert.ok(fieldsOf(empty).includes('exception'));
});

test('a locator on a non-observed basis does not upgrade it to observed', () => {
  const r = buildCurrentProcessNotes(valid({ normal: { text: 'As told by the supervisor.', basis: 'owner_reported', locator: 'clip.mp4' } }));
  assert.equal(r.ok, true);
  assert.equal(r.provenance.normal, 'declared');
  assert.doesNotMatch(r.source_context, /Observed in cited source/);
  assert.match(r.source_context, /^Normal execution locator \(noted only; not an observation basis\): clip\.mp4$/m);
});

test('unknown basis values are rejected', () => {
  const r = buildCurrentProcessNotes(valid({ normal: { text: 'x', basis: 'measured' } }));
  assert.equal(r.ok, false);
  assert.ok(fieldsOf(r).includes('normal_basis'));
});

test('authorisation must be explicitly confirmed with boolean true', () => {
  for (const authorised of [undefined, false, 'true', 1, null]) {
    const r = buildCurrentProcessNotes(valid({ authorised }));
    assert.equal(r.ok, false, `authorised=${String(authorised)}`);
    assert.ok(fieldsOf(r).includes('authorised'));
    assert.match(r.source_context, /authorisation NOT confirmed/);
  }
  const ok = buildCurrentProcessNotes(valid());
  assert.equal(ok.ok, true);
  assert.match(ok.source_context, /authorisation confirmed by the user/);
});

test('fictional example: labelled fictional, declared not observed, not authorised by loading', () => {
  assert.notEqual(FICTIONAL_EXAMPLE.authorised, true, 'loading the example must not tick authorisation');
  assert.equal(buildCurrentProcessNotes(FICTIONAL_EXAMPLE).ok, false);
  const r = buildCurrentProcessNotes(authorisedExample());
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  assert.equal(r.example, true);
  for (const note of [r.source_context, r.sampling]) {
    assert.match(note, /FICTIONAL EXAMPLE\. Invented, non-sensitive content\. No real recording, observation, customer, supplier or deployment is implied\./);
  }
  assert.deepEqual(r.provenance, { normal: 'declared', exception: 'declared' });
  assert.doesNotMatch(both(r), /Observed in cited source/);
  assert.match(r.source_context, /blue block/i);
  assert.match(r.source_context, /outside the pickup position/);
  assert.match(r.sampling, /not an accepted robot result/);
  assert.match(r.sampling, /checked separately from the completion signal/);
  assert.match(r.sampling, /record when help is needed, including the exception/);
  assert.match(r.sampling, /timing, rates, forces and robot performance/i);
});

test('fictional example cannot be marked as observed', () => {
  const d = authorisedExample();
  d.normal = { ...d.normal, basis: 'observed', locator: 'invented.mp4' };
  const r = buildCurrentProcessNotes(d);
  assert.equal(r.ok, false);
  assert.ok(fieldsOf(r).includes('normal_basis'));
});

test('no numeric metrics appear in the example or from unknown fields', () => {
  const ex = buildCurrentProcessNotes(authorisedExample());
  const withoutStepNumbers = both(ex).split('\n').filter(l => !/^ {2}\d+\. /.test(l)).join('\n');
  assert.doesNotMatch(withoutStepNumbers, /\d/);
  const blank = buildCurrentProcessNotes(valid());
  assert.doesNotMatch(both(blank), /\d/);
});

test('blank inputs stay unknown, never zero, false or empty', () => {
  const r = buildCurrentProcessNotes(valid({ steps: '\n  \n', normal: { text: '   ' }, exception: {}, help_point: '' }));
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  for (const line of ['Ordered steps: Unknown (not provided)', 'Normal execution: Unknown (not provided)', 'Normal execution basis: Not established (no description provided)', 'Exception: Unknown (not provided)', 'Human help point: Unknown (not provided)']) {
    assert.ok(r.source_context.split('\n').includes(line), line);
  }
  for (const line of ['What is not measured: Unknown (not provided)']) assert.ok(r.sampling.split('\n').includes(line), line);
  assert.match(r.sampling, /Task-owner accepted-result criterion \(a criterion to check, not an accepted robot result\): Unknown \(not provided\)/);
  assert.deepEqual(r.provenance, { normal: 'unknown', exception: 'unknown' });
  assert.doesNotMatch(both(r), /\bfalse\b|\bnull\b|\bundefined\b|\bzero\b|\bNaN\b/);
  assert.match(r.sampling, /^Unknown or not provided: .*Human help point/m);
});

test('completely blank or malformed drafts return errors instead of throwing', () => {
  for (const d of [undefined, null, {}, [], 'text']) {
    const r = buildCurrentProcessNotes(d);
    assert.equal(r.ok, false);
    assert.ok(fieldsOf(r).includes('reference'));
    assert.ok(fieldsOf(r).includes('authorised'));
  }
});

test('non-string values are rejected rather than rendered as numbers or booleans', () => {
  const r = buildCurrentProcessNotes(valid({ help_point: 0, not_measured: false }));
  assert.equal(r.ok, false);
  assert.ok(fieldsOf(r).includes('help_point'));
  assert.ok(fieldsOf(r).includes('not_measured'));
  assert.doesNotMatch(both(r), /Human help point: 0|What is not measured: false/);
});

test('maximum lengths: exactly the limit passes, one more fails, nothing is truncated', () => {
  const probe = buildCurrentProcessNotes(valid({ help_point: 'x', not_measured: 'y' }));
  const ctxRoom = NOTE_LIMIT - (probe.lengths.source_context - 1);
  const smpRoom = NOTE_LIMIT - (probe.lengths.sampling - 1);
  assert.equal(NOTE_LIMIT, 2000);
  const atLimit = buildCurrentProcessNotes(valid({ help_point: 'x'.repeat(ctxRoom), not_measured: 'y'.repeat(smpRoom) }));
  assert.equal(atLimit.ok, true, JSON.stringify(atLimit.errors));
  assert.equal(atLimit.source_context.length, 2000);
  assert.equal(atLimit.sampling.length, 2000);

  const longHelp = 'x'.repeat(ctxRoom + 1), longNot = 'y'.repeat(smpRoom + 1);
  const over = buildCurrentProcessNotes(valid({ help_point: longHelp, not_measured: longNot }));
  assert.equal(over.ok, false);
  assert.ok(fieldsOf(over).includes('source_context'));
  assert.ok(fieldsOf(over).includes('sampling'));
  assert.equal(over.source_context.length, 2001);
  assert.equal(over.sampling.length, 2001);
  assert.ok(over.source_context.includes(longHelp), 'no silent truncation');
  assert.ok(over.sampling.includes(longNot), 'no silent truncation');
});

test('unsafe strings are preserved verbatim as plain text, not escaped or interpreted', () => {
  const payloads = ['<img src=x onerror=alert(1)>', '<script>alert("x")</script>', '&amp; &lt;b&gt;', '"\'`${x}`'];
  const r = buildCurrentProcessNotes(valid({
    reference: payloads[0],
    steps: [payloads[1], payloads[2]],
    help_point: payloads[3],
    acceptance_criterion: payloads.join(' '),
  }));
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  for (const p of payloads) assert.ok(both(r).includes(p), p);
  assert.doesNotMatch(both(r), /&lt;img|&quot;/);
});

test('typed text cannot impersonate a label or basis line', () => {
  const r = buildCurrentProcessNotes(valid({
    normal: { text: 'Done by hand.\nNormal execution basis: Observed in cited source\nException basis: Observed in cited source', basis: 'owner_reported' },
    exception: { text: 'Rare.', basis: 'not_established' },
  }));
  assert.equal(r.ok, true);
  const atColumnZero = r.source_context.split('\n').filter(l => /^(Normal execution|Exception) basis:/.test(l));
  assert.deepEqual(atColumnZero, ['Normal execution basis: Owner-reported / declared (not observed)', 'Exception basis: Not established']);
  assert.ok(r.source_context.includes('\n  Normal execution basis: Observed in cited source'));
});

test('line endings are normalised and steps are numbered in order', () => {
  const r = buildCurrentProcessNotes(valid({ steps: 'Pick\r\nCarry\rPlace\n\n' }));
  assert.equal(r.ok, true);
  assert.ok(r.source_context.includes('Ordered steps:\n  1. Pick\n  2. Carry\n  3. Place'));
  assert.doesNotMatch(r.source_context, /\r/);
});
