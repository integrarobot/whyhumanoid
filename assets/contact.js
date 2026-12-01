(() => {
  const form = document.getElementById('contact-form');
  if (!form) return;
  const button = document.getElementById('contact-submit');
  const status = document.getElementById('contact-status');
  let pending = false;
  button.disabled = false;
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (pending || !form.reportValidity()) return;
    pending = true;
    button.disabled = true;
    button.textContent = 'Sending…';
    status.dataset.state = 'pending';
    status.textContent = 'Sending your message…';
    try {
      const body = Object.fromEntries(new FormData(form));
      const response = await fetch(form.dataset.endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(25_000),
      });
      const result = await response.json();
      if (!response.ok || result.ok !== true) {
        if (response.status === 429) throw new Error('You have sent several messages recently. Please try again later or email javier@integrarobot.com.');
        if (response.status === 400 || response.status === 413) throw new Error('Please check your details and keep your message between 10 and 5,000 characters.');
        throw new Error('We could not confirm your message was sent. Your text is still here. Please try again or email javier@integrarobot.com.');
      }
      form.reset();
      status.dataset.state = 'success';
      status.textContent = 'Your message has been sent to Javier. Thank you for getting in touch.';
    } catch (error) {
      status.dataset.state = 'error';
      status.textContent = error instanceof Error && !['TypeError', 'TimeoutError', 'AbortError', 'SyntaxError'].includes(error.name)
        ? error.message
        : 'We could not confirm your message was sent. Your text is still here. Please try again or email javier@integrarobot.com.';
    } finally {
      pending = false;
      button.disabled = false;
      button.textContent = 'Send message';
      status.focus();
    }
  });
})();
