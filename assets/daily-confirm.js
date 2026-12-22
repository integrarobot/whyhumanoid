// Why Humanoid? Daily confirmation page (/news/confirm/, tools/daily-signup-view.mjs). The token arrives in the link's
// #fragment, so it never reaches a server log or a referrer. It is kept in memory only and removed from the address
// bar at once; the reader then confirms with the button (link scanners that open the page confirm nothing). The server
// answers right after recording the confirmation; if that answer is lost, pressing the button again is safe: a link
// that was already used reports "already confirmed" for its original 48 hours.
(() => {
  const box = document.getElementById('dc');
  if (!box) return;
  const button = document.getElementById('dc-confirm');
  const status = document.getElementById('dc-status');
  const say = (state, text) => { status.dataset.state = state; status.textContent = text; };
  const match = /^#t=(nl_[A-Za-z0-9_-]{43})$/.exec(location.hash);
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  if (!match) {
    button.hidden = true;
    say('error', 'This page needs the link from your confirmation email. Open the link in the email again, or sign up on the News page to get a new one.');
    return;
  }
  const token = match[1];
  let pending = false;
  button.disabled = false;
  button.addEventListener('click', async () => {
    if (pending) return;
    pending = true;
    button.disabled = true;
    say('pending', 'Confirming…');
    try {
      const response = await fetch(box.dataset.endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token }),
        signal: AbortSignal.timeout(20_000),
      });
      const result = await response.json().catch(() => ({}));
      if (response.ok && (result.status === 'confirmed' || result.status === 'already_confirmed')) {
        button.hidden = true;
        const guide = document.createElement('a');
        guide.href = '/assets/humanoid-robots-the-opportunity.pdf';
        guide.download = 'humanoid-robots-the-opportunity.pdf';
        guide.textContent = 'Download Humanoid Robots: The Opportunity (PDF)';
        status.after(guide);
        const fallback = result.status === 'confirmed' ? 'Your subscription is confirmed.' : 'This subscription is already confirmed. No further action is needed.';
        say('success', typeof result.message === 'string' && result.message ? result.message : fallback);
        return;
      }
      if (response.status === 400) {
        button.hidden = true;
        say('error', 'This link has expired or is not valid. If you have not confirmed yet, sign up again on the News page to get a new link.');
        return;
      }
      button.disabled = false;
      say('error', response.status === 429 ? 'Too many attempts from your network. Please try again later.' : 'We could not confirm your subscription just now. Please press the button again.');
    } catch {
      button.disabled = false;
      say('error', 'We did not get an answer, so we cannot tell whether your subscription was confirmed. Press the button again: if it was, this page will say so.');
    } finally {
      pending = false;
      status.focus();
    }
  });
})();
