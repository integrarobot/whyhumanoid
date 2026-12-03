// Internal access (Javier, 3 Dec 2026): full access for the platform owner's own account, without a subscription,
// a diagnostic order or a professional release. The addresses come only from the Worker secret INTERNAL_ACCESS_EMAILS
// (wrangler secret put, per environment), never from Git, wrangler.toml or a public endpoint.
//
// Exact addresses only. Each entry is trimmed and lower-cased like a sign-in address (auth.normaliseEmail) and must be a
// plain ASCII address with no wildcard: "*@example.com", "@example.com", "example.com" or any pattern is dropped, so a
// domain or a similar address can never match. An empty or absent secret grants nothing, and removing an address ends
// its internal access on the next request. Internal access is not a subscription: it creates no Stripe record, order,
// release or renewal, and it does not make the account an operator (OPERATOR_EMAILS and the passkey stay separate).

const EXACT_ADDRESS = /^[a-z0-9!#$%&'+/=?^_`{|}~.-]{1,64}@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;

// The configured list: exact, normalised and without duplicates; anything that is not one exact address is dropped.
export function parseInternalAccessEmails(raw) {
  const out = new Set();
  for (const part of String(raw ?? '').split(/[\s,;]+/)) {
    const email = part.trim().toLowerCase();
    if (email && email.length <= 254 && EXACT_ADDRESS.test(email) && !email.includes('..') && !email.startsWith('.')) out.add(email);
  }
  return Object.freeze([...out]);
}

// Whether this signed-in address has internal access: an exact match with one configured address.
export function isInternalEmail(config, email) {
  const list = config?.internalAccessEmails;
  if (!Array.isArray(list) || !list.length || typeof email !== 'string') return false;
  const address = email.trim().toLowerCase();
  // Compared with exact addresses only, even if a list was built without parseInternalAccessEmails.
  return EXACT_ADDRESS.test(address) && list.includes(address);
}
