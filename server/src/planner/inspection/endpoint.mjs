// Disabled until explicitly mounted. Only trusted host dependencies, never identity from a form.
import { HttpError } from '../../http.js';
import { handle, primary } from './access.mjs';
import { InspectionDenied, InspectionFault, requireOk } from './errors.mjs';

const reply = (value, status = 200) => Response.json(value, { status, headers: {
  'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
} });
const readonly = new Set(['recent', 'receipt', 'recover']);
async function bodyOf(request) {
  requireOk(request.body);
  const reader = request.body.getReader(), decoder = new TextDecoder('utf-8', { fatal: true });
  let bytes = 0, text = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 2048) { await reader.cancel(); throw new InspectionDenied(); }
      try { text += decoder.decode(value, { stream: true }); } catch { throw new InspectionDenied(); }
    }
    try { text += decoder.decode(); } catch { throw new InspectionDenied(); }
  } finally { reader.releaseLock(); }
  let body;
  try { body = JSON.parse(text); } catch { throw new InspectionDenied(); }
  requireOk(body && Object.getPrototypeOf(body) === Object.prototype);
  return body;
}

export function traceEndpoint({ enabled = false, origin, authenticate,
  diagnose = event => console.error(JSON.stringify(event)), ...rights }) {
  return async (request, binding) => {
    if (enabled !== true) return reply({}, 404);
    let operation = 'unknown', phase = 'request';
    try {
      const url = new URL(request.url);
      const match = /^\/v1\/planner\/cases\/(case_[\w-]{6,64})\/inspection\/(view|recent|consent|use|receipt|withdraw|recover)$/.exec(url.pathname);
      requireOk(match && !url.search && request.method === 'POST' && request.headers.get('origin') === origin &&
        !request.headers.has('authorization') && request.headers.get('content-type') === 'application/json');
      operation = match[2];
      phase = 'authenticate';
      const db = primary(binding);
      const session = await authenticate(request, db, Math.floor(Date.now() / 1000), { cookie: true });
      requireOk(session?.via === 'cookie' && session.kind === 'session');
      phase = 'body';
      const body = await bodyOf(request);
      requireOk(match[1] === body.id && Object.keys(body).every(key => (key === 'cursor' && operation === 'recent') ||
        ['action', 'ticket', 'digest', 'output', 'view', 'id', 'renew'].includes(key)));
      phase = 'operation';
      const result = await handle(db, session, operation, body, rights);
      return result instanceof Response ? result : reply(result);
    } catch (error) {
      if (error instanceof InspectionDenied || (error instanceof HttpError && error.status >= 400 && error.status < 500)) return reply({ error: 'Trace unavailable' }, 403);
      // Never pass the error, request, identity, body, tokens or digests to logging.
      try { Promise.resolve(diagnose(Object.freeze({ event: 'planner_inspection_failure', operation, phase,
        kind: error instanceof InspectionFault ? error.kind : 'internal' }))).catch(() => {}); } catch { /* Logging cannot mask the fault response. */ }
      // A failed use may have consumed consent. Check history/receipt before any fresh consent.
      return reply({ error: 'Trace temporarily unavailable', retryable: readonly.has(operation) }, 503);
    }
  };
}
