import { HttpError } from '../../http.js';

const fail = () => { throw Object.assign(new HttpError(422, 'invalid_evidence'), { body: { field: 'recognition' } }); };
const object = value => value && typeof value === 'object' && !Array.isArray(value);
const number = (v, min, max, integer = false) => { if (!Number.isFinite(v) || typeof v !== 'number' || v < min || v > max || integer && !Number.isInteger(v)) fail(); return v; };
const frame = (v, duration, reference = false) => {
  if (!object(v)) fail();
  return {
    [reference ? 'frame_index' : 'index']: number(v[reference ? 'frame_index' : 'index'], 0, 3, true),
    time_s: number(v.time_s, 0, duration), width: number(v.width, 8, 512, true), height: number(v.height, 8, 512, true),
  };
};
const box = (v, f) => {
  if (!object(v)) fail();
  const out = { x: number(v.x, 0, f.width, true), y: number(v.y, 0, f.height, true), width: number(v.width, 8, f.width, true), height: number(v.height, 8, f.height, true) };
  if (out.x + out.width > f.width || out.y + out.height > f.height) fail();
  return out;
};

// Browser-computed evidence, validated structurally rather than independently reproduced by the server.
// Never a calibrated measurement, accepted cycle, semantic class or provider-generated verdict.
export function validateRecognition(raw, media) {
  if (!object(raw) || raw.technology !== 'OpenCV.js' || !/^4\.13\.0(?:-[A-Za-z0-9.]+)?$/.test(raw.version) || raw.algorithm !== 'TM_CCOEFF_NORMED' || raw.processing !== 'local_browser' || raw.source_sha256 !== media.sha256) fail();
  const reference = frame(raw.reference, media.duration_s, true), current = frame(raw.frame, media.duration_s);
  if (typeof raw.reference.label !== 'string' || !raw.reference.label.trim() || raw.reference.label.trim().length > 120) fail();
  reference.region = box(raw.reference.region, reference); reference.label = raw.reference.label.trim();
  const matchedBox = box(raw.box, current), score = number(raw.score, -1, 1), threshold = number(raw.threshold, .1, 1);
  if (typeof raw.matched !== 'boolean' || raw.matched !== (score >= threshold) || typeof raw.is_reference !== 'boolean' || raw.is_reference !== (reference.frame_index === current.index) || current.index === reference.frame_index && current.time_s !== reference.time_s || matchedBox.width !== reference.region.width || matchedBox.height !== reference.region.height) fail();
  if (raw.is_reference && matchedBox.x < reference.region.x + reference.region.width && matchedBox.x + matchedBox.width > reference.region.x && matchedBox.y < reference.region.y + reference.region.height && matchedBox.y + matchedBox.height > reference.region.y) fail();
  return { technology: 'OpenCV.js', version: raw.version, algorithm: 'TM_CCOEFF_NORMED', processing: 'local_browser', reference, frame: current, threshold, score, matched: raw.matched, is_reference: raw.is_reference, box: matchedBox, source_sha256: media.sha256 };
}
