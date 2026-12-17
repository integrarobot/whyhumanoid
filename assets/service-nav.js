(() => {
  const header = document.querySelector('header.hud, header.top');
  const signIn = header?.querySelector('.session-link');
  if (!signIn) return;

  const signOut = header.querySelector('.session-exit');
  const notice = header.querySelector('.session-status');
  // Spanish pages (17 Dec 2026) keep these labels in Spanish.
  const es = document.documentElement.lang === 'es';
  const measure = () => {
    const height = Math.ceil(header.getBoundingClientRect().height);
    document.documentElement.style.setProperty('--site-header-height', `${height}px`);
    if (header.classList.contains('hud')) document.documentElement.style.setProperty('--hud-h', `${height}px`);
  };
  measure();
  if (window.ResizeObserver) new ResizeObserver(measure).observe(header);
  else window.addEventListener('resize', measure);

  const sessionRequest = (path, method = 'GET') => fetch(path, {
    method, cache: 'no-store', credentials: 'same-origin', redirect: 'error',
  });
  function showSession(signedIn) {
    signIn.textContent = es ? (signedIn ? 'Tu solicitud' : 'Entrar') : (signedIn ? 'Your account' : 'Sign in');
    signOut.hidden = !signedIn;
  }
  let checking = false;
  async function refreshSession() {
    if (checking || signOut.disabled) return;
    // The cookie hint carries no credentials. The server confirms every signed-in state.
    if (!document.cookie.split(';').some(cookie => cookie.trim() === '__Host-wh_signed_in=1')) {
      showSession(false);
      return;
    }
    checking = true;
    try {
      const response = await sessionRequest('/v1/me');
      if (!signOut.disabled && (response.ok || response.status === 401)) showSession(response.ok);
    } catch { /* Keep the last confirmed state while the connection is unavailable. */ }
    finally { checking = false; }
  }
  signOut.addEventListener('click', async () => {
    signOut.disabled = true;
    notice.hidden = true;
    try {
      const response = await sessionRequest('/v1/auth/logout', 'POST');
      if (!response.ok && response.status !== 401) throw new Error('Sign-out failed');
      window.location.reload();
    } catch {
      notice.textContent = es ? 'No se ha podido cerrar la sesión. Inténtalo de nuevo.' : 'Sign-out could not be completed. Try again.';
      notice.hidden = false;
      signOut.disabled = false;
    }
  });
  window.addEventListener('pageshow', refreshSession);
  window.addEventListener('focus', refreshSession);
  refreshSession();
})();
