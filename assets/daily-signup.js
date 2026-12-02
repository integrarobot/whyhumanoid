// Why Humanoid? Daily signup on /news/ and in the home page hero (tools/daily-signup-view.mjs; one form per page). Sends the form as JSON to the site's own API
// origin and reports each state in the live region. The typed address stays in the field on any failure. Without
// JavaScript the same form posts directly and lands on /news/check-your-inbox/.
(() => {
  const form = document.getElementById('ds-form');
  if (!form) return;
  const button = document.getElementById('ds-submit');
  const status = document.getElementById('ds-status');
  const fallback = 'We could not tell whether your signup went through. Your address is still here. If no confirmation email arrives within a few minutes, please try again.';
  let pending = false;
  const say = (state, text) => { status.dataset.state = state; status.textContent = text; };
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (pending || !form.reportValidity()) return;
    pending = true;
    button.disabled = true;
    say('pending', 'Sending your confirmation email…');
    const data = new FormData(form);
    try {
      const response = await fetch(form.getAttribute('action'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          email: String(data.get('email') ?? ''),
          consent: data.get('consent') === 'yes',
          consent_version: String(data.get('consent_version') ?? ''),
          website: String(data.get('website') ?? ''),
        }),
        signal: AbortSignal.timeout(25_000),
      });
      const result = await response.json().catch(() => ({}));
      if (response.status === 202 && result.ok === true) {
        form.querySelector('#ds-consent').checked = false;
        form.querySelector('#ds-email').value = '';
        say('success', 'Check your inbox: we have sent a link to confirm your subscription. It expires in 48 hours.');
        return;
      }
      if (result.error === 'invalid_email') say('error', 'That email address does not look valid. Please check it and try again.');
      else if (result.error === 'consent_required') say('error', 'Please tick the consent box to subscribe.');
      else if (result.error === 'consent_outdated') say('error', 'This form has changed since you opened the page. Please reload the page and try again.');
      else if (response.status === 429) say('error', 'There have been too many signup requests from your network. Please try again later.');
      else say('error', fallback);
    } catch {
      say('error', fallback);
    } finally {
      pending = false;
      button.disabled = false;
      status.focus();
    }
  });
})();
