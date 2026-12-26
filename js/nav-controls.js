/* ==========================================================================
   Navbar controls — menu drawer, pause motion, text size, language
   Shared by the home page and the inner pages.
   ========================================================================== */
(() => {
  'use strict';

  const root = document.documentElement;
  const $ = (sel, r = document) => r.querySelector(sel);

  /* ---------- Menu drawer ------------------------------------------------ */
  const header = $('#site-header');
  const toggle = $('#nav-toggle');
  const nav = $('#primary-nav');
  const scrim = $('#nav-scrim');
  const closeBtn = nav ? $('[data-nav-close]', nav) : null;

  if (header && toggle && nav) {
    const setOpen = (open) => {
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
      nav.classList.toggle('is-open', open);
      document.body.classList.toggle('nav-open', open);
      if (scrim) scrim.hidden = !open;
      if (open) {
        const first = $('a', nav);
        if (first) window.setTimeout(() => first.focus({ preventScroll: true }), 260);
      }
    };

    toggle.addEventListener('click', () => {
      const open = toggle.getAttribute('aria-expanded') !== 'true';
      setOpen(open);
      if (!open) toggle.focus({ preventScroll: true });
    });

    if (scrim) scrim.addEventListener('click', () => { setOpen(false); toggle.focus({ preventScroll: true }); });
    if (closeBtn) closeBtn.addEventListener('click', () => { setOpen(false); toggle.focus({ preventScroll: true }); });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
        setOpen(false);
        toggle.focus({ preventScroll: true });
      }
    });

    nav.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => {
      if (toggle.getAttribute('aria-expanded') === 'true') {
        setOpen(false);
      }
    }));

    const mq = window.matchMedia('(min-width: 921px)');
    mq.addEventListener('change', (e) => {
      if (e.matches && toggle.getAttribute('aria-expanded') === 'true') setOpen(false);
    });
  }

  /* ---------- Scroll state ----------------------------------------------- */
  if (header) {
    let ticking = false;
    const update = () => {
      header.classList.toggle('is-scrolled', window.scrollY > 8);
      ticking = false;
    };
    const onScroll = () => {
      if (!ticking) { ticking = true; window.requestAnimationFrame(update); }
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
  }

  /* ---------- Pause / play motion ---------------------------------------- */
  const motionBtn = $('#motion-toggle');
  if (motionBtn) {
    const setPaused = (paused) => {
      root.classList.toggle('motion-paused', paused);
      motionBtn.setAttribute('aria-pressed', String(paused));
      motionBtn.setAttribute('aria-label', paused ? 'Play animations' : 'Pause animations');
      motionBtn.setAttribute('title', paused ? 'Play animations' : 'Pause animations');
      motionBtn.innerHTML = paused
        ? '<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M4.2 2.4v11.2L13.4 8Z" fill="currentColor"/></svg>'
        : '<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><rect x="3" y="2" width="3.6" height="12" rx="1" fill="currentColor"/><rect x="9.4" y="2" width="3.6" height="12" rx="1" fill="currentColor"/></svg>';
    };
    let paused = false;
    try { paused = window.localStorage.getItem('rasta_motion') === 'paused'; } catch (e) { /* ignore */ }
    setPaused(paused);
    motionBtn.addEventListener('click', () => {
      paused = !paused;
      setPaused(paused);
      try { window.localStorage.setItem('rasta_motion', paused ? 'paused' : 'play'); } catch (e) { /* ignore */ }
    });
  }

  /* ---------- Text size (A+ cycles 100% → 112% → 125%) ------------------- */
  const fontBtn = $('#font-toggle');
  const SIZES = ['1', '2', '3'];
  if (fontBtn) {
    let size = '1';
    try { size = window.localStorage.getItem('rasta_textsize') || '1'; } catch (e) { /* ignore */ }
    if (!SIZES.includes(size)) size = '1';
    const apply = (value) => {
      root.dataset.textsize = value;
      fontBtn.textContent = value === '1' ? 'A+' : value === '2' ? 'A+' : 'A+';
      fontBtn.setAttribute('aria-label', `Text size ${Math.round((value === '1' ? 1 : value === '2' ? 1.125 : 1.25) * 100)} percent. Click to change.`);
    };
    apply(size);
    fontBtn.addEventListener('click', () => {
      size = SIZES[(SIZES.indexOf(size) + 1) % SIZES.length];
      apply(size);
      try { window.localStorage.setItem('rasta_textsize', size); } catch (e) { /* ignore */ }
    });
  }

  /* ---------- Language (EN ↔ اردو) --------------------------------------- */
  const langBtn = $('#lang-toggle');
  const langLabel = $('#lang-label');
  if (langBtn) {
    let lang = 'en';
    try { lang = window.localStorage.getItem('rasta_lang') || 'en'; } catch (e) { /* ignore */ }
    const apply = (value) => {
      root.dataset.lang = value;
      if (langLabel) langLabel.textContent = value === 'ur' ? 'اردو' : 'EN';
      langBtn.setAttribute('aria-label', value === 'ur' ? 'Switch language to English' : 'Switch language to Urdu');
      langBtn.setAttribute('aria-pressed', String(value === 'ur'));
    };
    apply(lang === 'ur' ? 'ur' : 'en');
    langBtn.addEventListener('click', () => {
      lang = lang === 'ur' ? 'en' : 'ur';
      apply(lang);
      try { window.localStorage.setItem('rasta_lang', lang); } catch (e) { /* ignore */ }
    });
  }
})();
