export class HttpError extends Error {
  constructor(status, code, detail) {
    super(code);
    this.status = status;
    this.code = code;
    this.detail = detail;
  }
}

// Every API response is uncacheable. Premium responses add `private` and vary on Authorization.
// extraHeaders values may be arrays (several Set-Cookie headers).
export function json(status, body, extraHeaders = {}) {
  const headers = new Headers({ 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
  for (const [k, v] of Object.entries(extraHeaders)) {
    if (Array.isArray(v)) { headers.delete(k); for (const x of v) headers.append(k, x); } else headers.set(k, v);
  }
  return new Response(JSON.stringify(body), { status, headers });
}

export function privateJson(status, body, extraHeaders = {}) {
  return json(status, body, { 'cache-control': 'private, no-store', vary: 'Authorization, Cookie', ...extraHeaders });
}

// Reads a request body as text, up to maxBytes (security CY-08, 1 Dec 2026). A declared Content-Length over the limit is
// refused without reading; otherwise the stream is read chunk by chunk and cancelled as soon as more than maxBytes have
// arrived, so an oversized or endless body is never buffered whole. Decoding is the same UTF-8 decoding as
// request.text() (BOM stripped, invalid bytes replaced), streamed so a character split across chunks is kept.
export async function readText(request, maxBytes) {
  const declared = request.headers.get('content-length');
  if (declared !== null && /^\d+$/.test(declared.trim()) && Number(declared) > maxBytes) {
    await request.body?.cancel().catch(() => {});
    throw new HttpError(413, 'payload_too_large');
  }
  if (!request.body) return '';
  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let received = 0;
  let text = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      received += value.byteLength;
      if (received > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new HttpError(413, 'payload_too_large');
      }
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
  return text + decoder.decode();
}

// Browser-only routes (sign-in): a JSON body, never a form or text/plain "simple" request, and only from the site.
export function requireJson(request) {
  const type = (request.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
  if (type !== 'application/json') throw new HttpError(415, 'json_required');
}
export function requireSiteOrigin(request, allowedOrigins) {
  const origin = request.headers.get('origin');
  if (!origin || !allowedOrigins.includes(origin)) throw new HttpError(403, 'origin_not_allowed');
}

export async function readJson(request, maxBytes = 16_384) {
  const text = await readText(request, maxBytes);
  try {
    const value = JSON.parse(text || '{}');
    if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new Error('not an object');
    return value;
  } catch {
    throw new HttpError(400, 'invalid_json');
  }
}

export function corsHeaders(request, allowedOrigins) {
  const origin = request.headers.get('origin');
  if (!origin || !allowedOrigins.includes(origin)) return {};
  return {
    'access-control-allow-origin': origin,
    'access-control-allow-methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    'access-control-allow-headers': 'Authorization, Content-Type',
    'access-control-max-age': '600',
    vary: 'Origin',
  };
}

export function withHeaders(response, headers) {
  const merged = new Headers(response.headers);
  for (const [key, value] of Object.entries(headers)) {
    if (key === 'vary' && merged.has('vary')) merged.set('vary', `${merged.get('vary')}, ${value}`);
    else merged.set(key, value);
  }
  return new Response(response.body, { status: response.status, headers: merged });
}
