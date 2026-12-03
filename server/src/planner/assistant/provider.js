// Planning assistant model providers (3 Dec 2026). The only network destination is the OpenAI Responses API at a fixed
// address, called by the Worker with a server-held secret (OPENAI_API_KEY, a Worker secret). The browser never calls it.
// A provider takes one Responses API request body and returns the parsed response object, or throws a ProviderError
// whose kind says what happened and whether the provider certainly did no paid work (certain: true) or may have
// (certain: false). Raw provider bodies and the key are never copied into an error, a log line or a client answer.
//
// The request and response shapes follow the Responses API: POST /v1/responses with model, instructions, input items
// (messages, function_call and function_call_output items), tools of type "function", max_output_tokens, store:false,
// text.format json_schema; the response has status, output items (message with output_text content, function_call with
// call_id, name and JSON arguments, reasoning) and usage (input_tokens, output_tokens, total_tokens).

export const OPENAI_RESPONSES_URL = 'https://api.openai.com/v1/responses';
export const MAX_REQUEST_BYTES = 200_000;
export const MAX_RESPONSE_BYTES = 512_000;

export class ProviderError extends Error {
  // kind: not_configured | auth | rate_limited | bad_request | server | timeout | network | invalid_response | too_large
  constructor(kind, { status = null, certain = false } = {}) {
    super(`provider_${kind}`);
    this.kind = kind;
    this.status = status;
    this.certain = certain;
  }
}

// Reads a response body up to maxBytes, cancelling the stream beyond it.
async function readBounded(response, maxBytes, signal) {
  const declared = response.headers.get('content-length');
  if (declared && /^\d+$/.test(declared) && Number(declared) > maxBytes) { await response.body?.cancel().catch(() => {}); throw new ProviderError('too_large', { status: response.status }); }
  if (!response.body) return '';
  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let text = '', bytes = 0;
  try {
    for (;;) {
      if (signal?.aborted) throw new ProviderError('timeout');
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) { await reader.cancel().catch(() => {}); throw new ProviderError('too_large', { status: response.status }); }
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    try { reader.releaseLock(); } catch { /* pending read on abort */ }
  }
  return text + decoder.decode();
}

// The OpenAI Responses API adapter. fetchImpl is injectable for deterministic tests; the address is fixed here.
export function createOpenAIProvider({ apiKey, fetchImpl = (...a) => fetch(...a) } = {}) {
  if (!apiKey) return null;
  return {
    name: 'openai',
    async respond(body, { signal } = {}) {
      const payload = JSON.stringify(body);
      if (new TextEncoder().encode(payload).byteLength > MAX_REQUEST_BYTES) throw new ProviderError('too_large', { certain: true });
      let response;
      try {
        response = await fetchImpl(OPENAI_RESPONSES_URL, {
          method: 'POST',
          headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json', accept: 'application/json' },
          body: payload,
          signal,
          redirect: 'manual',
        });
      } catch {
        // Aborted by our deadline, or the connection failed: the provider may or may not have started paid work.
        throw new ProviderError(signal?.aborted ? 'timeout' : 'network');
      }
      const status = response.status;
      if (status === 401 || status === 403) { await response.body?.cancel().catch(() => {}); throw new ProviderError('auth', { status, certain: true }); }
      if (status === 429) { await response.body?.cancel().catch(() => {}); throw new ProviderError('rate_limited', { status, certain: true }); }
      if (status >= 400 && status < 500) { await response.body?.cancel().catch(() => {}); throw new ProviderError('bad_request', { status, certain: true }); }
      if (status !== 200) { await response.body?.cancel().catch(() => {}); throw new ProviderError('server', { status }); }
      let text;
      try { text = await readBounded(response, MAX_RESPONSE_BYTES, signal); } catch (e) { if (e instanceof ProviderError) throw e; throw new ProviderError(signal?.aborted ? 'timeout' : 'network', { status }); }
      try {
        const parsed = JSON.parse(text);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('not an object');
        return parsed;
      } catch {
        throw new ProviderError('invalid_response', { status });
      }
    },
  };
}

// A deterministic provider for tests and local browser checks: `script(body, call)` returns a response object (or throws
// a ProviderError). It records every request body it receives. Never configured from the Worker environment.
export function createScriptedProvider(script) {
  const calls = [];
  return {
    name: 'scripted',
    calls,
    async respond(body, { signal } = {}) {
      calls.push(JSON.parse(JSON.stringify(body)));
      const out = await script(body, calls.length, { signal });
      if (signal?.aborted) throw new ProviderError('timeout');
      return out;
    },
  };
}

// Helpers to build Responses API objects (used by the scripted provider and tests).
export const mockUsage = (input = 900, output = 300) => ({ input_tokens: input, output_tokens: output, total_tokens: input + output });
export const mockAnswer = (obj, usage = mockUsage()) => ({
  id: 'resp_mock', object: 'response', status: 'completed', error: null, incomplete_details: null,
  output: [{ type: 'message', id: 'msg_mock', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: typeof obj === 'string' ? obj : JSON.stringify(obj), annotations: [] }] }],
  usage,
});
export const mockToolCall = (name, args, callId = `call_${name}`, usage = mockUsage(700, 60)) => ({
  id: 'resp_mock_tool', object: 'response', status: 'completed', error: null, incomplete_details: null,
  output: [{ type: 'function_call', id: `fc_${callId}`, call_id: callId, name, arguments: JSON.stringify(args), status: 'completed' }],
  usage,
});
