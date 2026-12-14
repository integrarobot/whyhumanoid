import { HttpError } from '../../http.js';
import { validateRecognition } from './recognition.js';

const fail = field => { throw Object.assign(new HttpError(422, 'invalid_evidence'), { body: { field } }); };
const text = (v, field, max = 2000, required = true) => {
  if (v === undefined && !required) return '';
  if (typeof v !== 'string' || v.trim().length > max || required && !v.trim()) fail(field);
  return v.trim();
};
const number = (v, field, min, max) => { if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) fail(field); return v; };
const choice = (v, field, values) => { if (!values.includes(v)) fail(field); return v; };
export const VISION_LIMITS = Object.freeze({ records: 200, fileBytes: 150_000_000, duration: 1800, frames: 4, frameBase64: 30_000, requestBytes: 160_000 });
export function validateMedia(d) {
  if (!d || typeof d !== 'object') fail('data');
  if (!/^[a-f0-9]{64}$/.test(d.sha256)) fail('sha256');
  return {
    title: text(d.title, 'title', 200), filename: text(d.filename, 'filename', 200), sha256: d.sha256,
    mime: choice(d.mime, 'mime', ['video/mp4', 'video/webm', 'video/quicktime', 'image/jpeg', 'image/png', 'image/webp']),
    bytes: number(d.bytes, 'bytes', 1, VISION_LIMITS.fileBytes), duration_s: number(d.duration_s, 'duration_s', 0, VISION_LIMITS.duration),
    task_ref: text(d.task_ref, 'task_ref', 100), source_context: text(d.source_context, 'source_context'),
    sampling: text(d.sampling, 'sampling'),
  };
}
export function validateObservation(d, media) {
  if (!d || typeof d !== 'object' || !media) fail('media_ref');
  const kind = choice(d.type, 'type', ['visible_action', 'constraint', 'exception', 'cycle']);
  const basis = choice(d.basis, 'basis', ['manual_observation', 'ai_interpretation', 'computer_vision']);
  const status = choice(d.status, 'status', ['proposed', 'reviewed', 'rejected']);
  const start = number(d.start_s, 'start_s', 0, media.duration_s), end = number(d.end_s, 'end_s', start, media.duration_s);
  if (kind === 'cycle' && (basis !== 'manual_observation' || end <= start || d.complete_accepted_cycle !== true || !media.mime.startsWith('video/'))) fail('complete_accepted_cycle');
  const recognition = basis === 'computer_vision' ? validateRecognition(d.recognition, media) : null;
  if (recognition && (kind !== 'visible_action' || end !== start || start !== recognition.frame.time_s || d.complete_accepted_cycle === true || d.model !== `OpenCV.js ${recognition.version}`)) fail('recognition');
  if (!recognition && d.recognition !== undefined) fail('recognition');
  return {
    media_ref: text(d.media_ref, 'media_ref', 100), task_ref: media.task_ref,
    title: text(d.title, 'title', 200), statement: text(d.statement, 'statement'), type: kind, basis, status,
    start_s: start, end_s: end, limitations: text(d.limitations, 'limitations'),
    review_note: text(d.review_note, 'review_note', 2000, status === 'reviewed'),
    complete_accepted_cycle: kind === 'cycle',
    // AI suggestions cannot be relabelled as measured cycles. The original source and model remain visible on review.
    model: text(d.model, 'model', 100, false),
    ...(recognition ? { recognition } : {}),
  };
}

// Capacity only, not a physical robot simulation. Human sample cycles and hypothetical robot cycles never mix.
export function capacityScenario(records, raw) {
  const source = records.find(r => r.id === raw.media_ref && r.kind === 'media');
  if (!source) fail('media_ref');
  const cycles = records.filter(r => r.kind === 'observation' && r.data.media_ref === source.id && r.data.type === 'cycle' && r.data.status === 'reviewed' && r.data.basis === 'manual_observation').sort((a,b) => a.data.start_s - b.data.start_s);
  const missing = [];
  if (!cycles.length) missing.push('reviewed complete accepted cycles from this source');
  if (cycles.some((r,i) => i && r.data.start_s < cycles[i-1].data.end_s)) missing.push('non-overlapping cycle intervals');
  const fields = { robot_cycle_s: [0.01, 86400], availability: [0,1], accepted_fraction: [0,1], intervention_s_per_cycle: [0,86400], hours: [0.01,8760], demand: [0,1e9] };
  const inputs = { media_ref: source.id };
  for (const [k,[min,max]] of Object.entries(fields)) {
    if (raw[k] === undefined || raw[k] === null || raw[k] === '') { missing.push(k); inputs[k] = null; }
    else inputs[k] = number(raw[k], k, min, max);
  }
  inputs.assumptions = text(raw.assumptions, 'assumptions', 2000, false);
  if (!inputs.assumptions) missing.push('basis of robot assumptions');
  const durations = cycles.map(r => r.data.end_s - r.data.start_s);
  const sample = durations.length ? { n: durations.length, min_s: Math.min(...durations), max_s: Math.max(...durations), mean_s: durations.reduce((a,b)=>a+b,0)/durations.length, observation_refs: cycles.map(r=>r.id), reviewed_intervals: cycles.map(r=>({id:r.id,start_s:r.data.start_s,end_s:r.data.end_s,review_note:r.data.review_note})) } : null;
  const result = missing.length ? null : (() => {
    const seconds = inputs.hours * 3600;
    const capacity = seconds * inputs.availability / (inputs.robot_cycle_s + inputs.intervention_s_per_cycle) * inputs.accepted_fraction;
    return { hypothetical_accepted_capacity: capacity, demand_served: Math.min(inputs.demand, capacity), unmet_demand: Math.max(0, inputs.demand-capacity), observed_sample_rate_per_hour: 3600/sample.mean_s };
  })();
  return { schema: 'whyhumanoid.operation-scenario/1', status: missing.length ? 'not_estimable' : 'hypothetical', inputs, source: source.data, sample, outputs: result, missing, formula: 'hours * 3600 * availability / (robot_cycle_s + intervention_s_per_cycle) * accepted_fraction', limitations: 'Selected human cycles describe this sample only. Robot inputs are assumptions, not performance inferred from video. No collision, reach, grasp, safety or physical feasibility validation. No cash-saving or ROI claim.' };
}
