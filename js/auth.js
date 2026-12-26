/* ==========================================================================
   Rasta Logistics — demo sign-in
   Demo account: admin / rasta@2026  (stored in localStorage, client side only)
   ========================================================================== */
(() => {
  'use strict';

  const SESSION_KEY = 'rasta_session';
  const DEMO = { user: 'admin', pass: 'rasta@2026', name: 'Rasta Admin' };

  const yearEl = document.querySelector('#auth-year');
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  // Already signed in? Go straight to the dashboard.
  try {
    if (window.localStorage.getItem(SESSION_KEY)) {
      window.location.replace('admin.html');
      return;
    }
  } catch (e) { /* storage can be blocked */ }

  const form = document.querySelector('#login-form');
  if (!form) return;

  const userInput = document.querySelector('#login-user');
  const passInput = document.querySelector('#login-pass');
  const remember = document.querySelector('#login-remember');
  const errorEl = document.querySelector('#login-error');
  const submit = document.querySelector('#login-submit');
  const submitLabel = submit.querySelector('.auth-submit-label');
  const reveal = document.querySelector('#login-reveal');
  const fill = document.querySelector('#demo-fill');

  const setError = (message) => {
    errorEl.hidden = !message;
    errorEl.textContent = message || '';
    for (const wrap of form.querySelectorAll('.auth-input-wrap')) {
      wrap.classList.toggle('is-invalid', Boolean(message));
    }
    userInput.setAttribute('aria-invalid', message ? 'true' : 'false');
    passInput.setAttribute('aria-invalid', message ? 'true' : 'false');
  };

  [userInput, passInput].forEach((input) => input.addEventListener('input', () => {
    if (!errorEl.hidden) setError('');
  }));

  if (reveal) {
    reveal.addEventListener('click', () => {
      const show = passInput.type === 'password';
      passInput.type = show ? 'text' : 'password';
      reveal.setAttribute('aria-pressed', String(show));
      reveal.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
      passInput.focus({ preventScroll: true });
    });
  }

  if (fill) {
    fill.addEventListener('click', () => {
      userInput.value = DEMO.user;
      passInput.value = DEMO.pass;
      setError('');
      submit.focus({ preventScroll: true });
    });
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const user = userInput.value.trim();
    const pass = passInput.value;
    if (!user || !pass) {
      setError('Enter your username and password to continue.');
      (user ? passInput : userInput).focus();
      return;
    }
    setError('');

    submit.disabled = true;
    submitLabel.textContent = 'Signing in…';

    // Small pause so the button state is visible (no backend in this demo).
    window.setTimeout(() => {
      const okUser = user.toLowerCase() === DEMO.user || user.toLowerCase() === 'admin@rasta.pk';
      if (!okUser || pass !== DEMO.pass) {
        submit.disabled = false;
        submitLabel.textContent = 'Sign in';
        setError('That username or password is not right. Use the demo login below.');
        passInput.select();
        return;
      }
      const session = {
        user: DEMO.user,
        name: DEMO.name,
        at: Date.now(),
        remember: Boolean(remember && remember.checked),
      };
      try {
        window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
        if (!session.remember) window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
      } catch (e) { /* ignore */ }
      submitLabel.textContent = 'Opening dashboard…';
      window.location.href = 'admin.html';
    }, 450);
  });
})();
