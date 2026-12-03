// A shared invitation page. The API alone decides eligibility and dates; the browser never receives an allowlist.
(() => {
  'use strict';
  const $ = (id) => document.getElementById('community-' + id);
  const root = document.getElementById('community');
  if (!root) return;
  const date = (n) => new Date(n * 1000).toLocaleString('en-GB', { dateStyle: 'long', timeStyle: 'short', timeZone: 'UTC' }) + ' UTC';
  let pending = new URLSearchParams(location.hash.slice(1)).get('login');
  if (pending) history.replaceState(null, '', location.pathname); // no token kept in the URL or storage
  const say = (text) => { $('status').textContent = text; };
  async function api(path, body) {
    try {
      const r = await fetch('/v1/' + path, { method: body === undefined ? 'GET' : 'POST', credentials: 'same-origin', cache: 'no-store', headers: body === undefined ? {} : { 'content-type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
      return { status: r.status, data: await r.json().catch(() => ({})) };
    } catch { return { status: 0, data: {} }; }
  }
  const error = (r) => r.status === 429 ? 'Too many requests. Please try again later.' : 'We could not complete this step. Please try again, or contact Javier.';
  async function refresh() {
    root.setAttribute('aria-busy', 'true');
    for (const id of ['login', 'confirm', 'activate', 'account', 'open', 'signout']) $(id).hidden = true;
    if (pending) { $('confirm').hidden = false; say('Continue to verify your sign-in. Your gift starts only when you activate it.'); root.setAttribute('aria-busy', 'false'); return; }
    const me = await api('me');
    if (me.status === 401) { $('login').hidden = false; say('Sign in with the email that received your invitation.'); }
    else if (me.status !== 200) say(error(me));
    else {
      $('account').hidden = $('signout').hidden = false;
      $('account').textContent = 'Signed in as ' + me.data.email;
      const r = await api('community'), g = r.data;
      if (r.status !== 200) say(error(r));
      else if (g.status === 'active') {
        say('Your community gift is active from ' + date(g.activated_at) + ' until ' + date(g.expires_at) + '. It ends automatically, with no charge.' + subscriptionNote(me.data.access));
        $('open').hidden = false;
      } else if (g.status === 'invited') {
        say('Your invitation is ready. Activate 12 months of full access, with no card or automatic renewal.' + subscriptionNote(me.data.access));
        $('activate').hidden = false;
      } else if (g.status === 'expired') {
        say('Your community gift ended on ' + date(g.expires_at) + '. It cannot be restarted. You have not been charged for it.' + subscriptionNote(me.data.access)); $('open').hidden = false;
      } else if (g.status === 'revoked') say('This community gift is no longer available. Contact Javier if you need help.');
      else if (g.status === 'unavailable') say('Gift activation is temporarily unavailable. Please try again later.');
      else say('This email is not on the invitation list. Use the address that received Javier’s invitation, or contact him for help.');
    }
    root.setAttribute('aria-busy', 'false');
  }
  function subscriptionNote(a) {
    const s = a?.source === 'subscription' ? a : a?.subscription;
    if (!s || s.status === 'none') return '';
    if (s.active && !s.cancel_at_period_end) return ' You also have a separate paid subscription that renews on ' + date(s.current_period_end) + '. This gift does not change or cancel it. Manage it in your account.';
    return ' Your separate paid subscription is unchanged. Check its status in your account.';
  }
  async function busy(button, action) { button.disabled = true; try { await action(); } finally { button.disabled = false; } }
  $('login').addEventListener('submit', (e) => {
    e.preventDefault(); const b = $('login').querySelector('button');
    busy(b, async () => { const r = await api('auth/magic-link', { email: $('email').value, return_to: 'community' }); say(r.status === 202 ? 'Check your inbox for your sign-in link. It works once and expires in 15 minutes.' : r.status === 400 ? 'Please enter a valid email address.' : error(r)); });
  });
  $('confirm').addEventListener('click', () => busy($('confirm'), async () => {
    const r = await api('auth/redeem', { token: pending });
    if (r.status === 200) { pending = null; await refresh(); }
    else if ([400, 401].includes(r.status)) { pending = null; await refresh(); say('This sign-in link has expired or was already used. Request a new one.'); }
    else say(error(r));
  }));
  $('activate').addEventListener('click', () => busy($('activate'), async () => {
    const r = await api('community/activate', {});
    if (r.status === 200 || [401, 403].includes(r.status)) await refresh(); else say(error(r));
  }));
  $('signout').addEventListener('click', () => busy($('signout'), async () => {
    const r = await api('auth/logout', {}); if ([200, 401].includes(r.status)) await refresh(); else say(error(r));
  }));
  addEventListener('hashchange', () => {
    const token = new URLSearchParams(location.hash.slice(1)).get('login');
    if (token) { pending = token; history.replaceState(null, '', location.pathname); refresh(); }
  });
  refresh();
})();
