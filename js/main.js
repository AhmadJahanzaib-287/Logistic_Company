/* ==========================================================================
   Rasta Logistics — main script
   - Header state + mobile navigation
   - Hero route map (renders Natural Earth outline from js/geo.js, animates a shipment)
   - Tracking lookup (demo record for RS-2601-04817)
   - Multi-step quote request form
   ========================================================================== */
(() => {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const svgEl = (tag, attrs = {}) => {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    return el;
  };

  /* Header, menu drawer and nav controls live in js/nav-controls.js. */

  /* ======================================================================
     Branded page loader
     ====================================================================== */
  function initPageLoader() {
    const loader = $('#page-loader');
    if (!loader) {
      document.body.classList.remove('loader-open');
      return;
    }

    if (reduceMotion) {
      loader.remove();
      document.body.classList.remove('loader-open');
      return;
    }

    window.setTimeout(() => {
      loader.classList.add('is-hidden');
      document.body.classList.remove('loader-open');
      window.setTimeout(() => loader.remove(), 600);
    }, 3800);
  }

  /* ======================================================================
     Page reveal motion & reading progress
     ====================================================================== */
  function initPageMotion() {
    const header = $('#site-header');

    const updateProgress = () => {
      const scrollable = document.documentElement.scrollHeight - window.innerHeight;
      const progress = scrollable > 0 ? Math.min(1, Math.max(0, window.scrollY / scrollable)) : 0;
      if (header) header.style.setProperty('--scroll-progress', `${(progress * 100).toFixed(2)}%`);
    };
    updateProgress();
    window.addEventListener('scroll', updateProgress, { passive: true });
    window.addEventListener('resize', updateProgress);

    if (reduceMotion || !('IntersectionObserver' in window)) {
      $$('.reveal, .reveal-from-left').forEach((el) => el.classList.add('is-visible'));
      return;
    }

    const selectors = [
      '.section-head',
      '.service-row',
      '.step',
      '.fleet-card',
      '.tracking-copy',
      '.tracking-proof',
      '.quote-copy',
      '.quote-form',
      '.footer-grid',
    ];

    const revealEls = [];
    selectors.forEach((selector) => {
      $$(selector).forEach((el, index) => {
        if (!el.classList.contains('reveal') && !el.classList.contains('reveal-from-left')) {
          el.classList.add(selector === '.tracking-proof' || selector === '.quote-copy' ? 'reveal-from-left' : 'reveal');
        }
        const parentGroup = el.parentElement;
        if (parentGroup) {
          const siblings = $$(selector, parentGroup);
          const siblingIndex = Math.max(0, siblings.indexOf(el));
          el.style.setProperty('--reveal-delay', `${siblingIndex * 70}ms`);
        }
        revealEls.push(el);
      });
    });

    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          io.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -10% 0px', threshold: 0.12 });

    revealEls.forEach((el) => io.observe(el));
  }

  /* ======================================================================
     Scroll-spy for the primary navigation
     ====================================================================== */
  function initScrollSpy() {
    if (!('IntersectionObserver' in window)) return;
    const links = $$('.primary-nav ul a[href^="#"]');
    const map = new Map();
    links.forEach((a) => {
      const target = document.getElementById(a.getAttribute('href').slice(1));
      if (target) map.set(target, a);
    });
    if (!map.size) return;

    const visible = new Map();
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => visible.set(entry.target, entry.isIntersecting ? entry.intersectionRatio : 0));
      let best = null, bestRatio = 0;
      visible.forEach((ratio, el) => { if (ratio > bestRatio) { bestRatio = ratio; best = el; } });
      links.forEach((a) => a.classList.remove('is-active'));
      if (best && bestRatio > 0.12 && map.get(best)) map.get(best).classList.add('is-active');
    }, { rootMargin: '-20% 0px -45% 0px', threshold: [0, 0.12, 0.3, 0.6] });

    map.forEach((_, el) => io.observe(el));
  }

  /* ======================================================================
     Hero map
     ====================================================================== */
  function initMap() {
    const geo = window.RASTA_GEO;
    const svg = $('#map-svg');
    if (!geo || !svg) return;

    const gCountries = $('#map-countries');
    const gGrid = $('#map-grid');
    const gRoutes = $('#map-routes');
    const gCities = $('#map-cities');
    const gShipment = $('#map-shipment');

    const cityById = new Map(geo.cities.map((c) => [c.id, c]));

    // --- Graticule (decorative) ---
    for (let x = 60; x < geo.w; x += 96) gGrid.appendChild(svgEl('line', { x1: x, y1: 0, x2: x, y2: geo.h }));
    for (let y = 56; y < geo.h; y += 88) gGrid.appendChild(svgEl('line', { x1: 0, y1: y, x2: geo.w, y2: y }));

    // --- Countries: neighbours first, home last so its outline sits on top ---
    const ordered = [...geo.countries].sort((a, b) => (a.role === 'home' ? 1 : 0) - (b.role === 'home' ? 1 : 0));
    let homeD = '';
    ordered.forEach((c) => {
      gCountries.appendChild(svgEl('path', { d: c.d, class: 'map-land', 'data-iso': c.id, 'data-role': c.role }));
      if (c.role === 'home') homeD = c.d;
    });
    if (homeD) gCountries.appendChild(svgEl('path', { d: homeD, class: 'map-land-inner', 'aria-hidden': 'true' }));

    // --- Area labels ---
    (geo.labels || []).forEach((l) => {
      const t = svgEl('text', { x: l.x, y: l.y, class: `map-area-label ${l.cls}` });
      t.textContent = l.text;
      gCountries.appendChild(t);
    });

    // --- Routes ---
    const smoothPath = (pts, k = 0.85) => {
      if (pts.length < 2) return '';
      let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
      for (let i = 0; i < pts.length - 1; i++) {
        const p0 = pts[i - 1] || pts[i];
        const p1 = pts[i];
        const p2 = pts[i + 1];
        const p3 = pts[i + 2] || p2;
        const c1x = p1[0] + ((p2[0] - p0[0]) / 6) * k;
        const c1y = p1[1] + ((p2[1] - p0[1]) / 6) * k;
        const c2x = p2[0] - ((p3[0] - p1[0]) / 6) * k;
        const c2y = p2[1] - ((p3[1] - p1[1]) / 6) * k;
        d += `C${c1x.toFixed(1)} ${c1y.toFixed(1)} ${c2x.toFixed(1)} ${c2y.toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
      }
      return d;
    };

    // Main corridor first; it is the one the animated shipment follows.
    const MAIN_ROUTE = ['lahore', 'multan', 'bahawalpur', 'sukkur', 'hyderabad', 'karachi'];
    const ROUTES = [
      MAIN_ROUTE,
      ['karachi', 'kalat', 'quetta'],                              // N-25
      ['quetta', 'zhob', 'dikhan', 'kohat', 'peshawar'],           // N-50 → N-55
      ['hyderabad', 'sukkur', 'dikhan', 'kohat', 'peshawar'],      // N-55 Indus Highway
      ['gwadar', 'hoshab', 'panjgur', 'khuzdar', 'sukkur'],        // M-8
      ['gwadar', 'pasni', 'ormara', 'karachi'],                    // Makran Coastal Highway
      ['multan', 'dgkhan', 'loralai', 'quetta'],                   // N-70 link
      ['sukkur', 'quetta'],                                        // N-65
      ['multan', 'faisalabad'],                                    // M-4
      ['lahore', 'gujranwala', 'islamabad'],                       // N-5
      ['lahore', 'islamabad'],                                     // M-2
      ['lahore', 'sialkot'],                                       // M-11
      ['faisalabad', 'sargodha'],                                  // M-4
      ['sargodha', 'islamabad'],
      ['islamabad', 'peshawar'],                                   // M-1
      ['islamabad', 'abbottabad', 'gilgit'],                       // KKH
    ];
    const routeD = (ids) => smoothPath(ids.map((id) => [cityById.get(id).x, cityById.get(id).y]));
    const drawRoutes = [];

    ROUTES.forEach((ids, i) => {
      const d = routeD(ids);
      if (i === 0) {
        // done-overlay + active line for the animated shipment
        const done = svgEl('path', { d, class: 'map-route-done', pathLength: 100, 'stroke-dasharray': '100 100', 'stroke-dashoffset': 100 });
        const active = svgEl('path', { d, class: 'map-route-active', id: 'map-route-active' });
        gRoutes.append(done, active);
        drawRoutes.push({ active, done, ids });
      } else {
        gRoutes.appendChild(svgEl('path', { d, class: 'map-route' }));
      }
    });

    // --- Cities ---
    const cityEls = new Map();
    geo.cities.filter((c) => !c.wp).forEach((c) => {
      const g = svgEl('g', { class: `map-city${c.major ? ' major' : ''}`, transform: `translate(${c.x} ${c.y})` });
      g.appendChild(svgEl('circle', { r: c.major ? 7 : 6, class: 'map-city-ring' }));
      g.appendChild(svgEl('circle', { r: c.major ? 4 : 2.7, class: 'map-city-dot' }));
      const dx = c.lx - c.x, dy = c.ly - c.y;
      const label = svgEl('text', {
        x: dx, y: dy + 1,
        class: 'map-city-label',
        'text-anchor': dx < 0 ? 'end' : 'start',
        'dominant-baseline': 'middle',
      });
      label.textContent = c.name;
      g.appendChild(label);
      gCities.appendChild(g);
      cityEls.set(c.id, g);
    });

    // --- Animated shipment along the main route ---
    const { active, done, ids } = drawRoutes[0];
    const total = active.getTotalLength();
    const N = 600;
    const samples = [];
    for (let i = 0; i <= N; i++) {
      const pt = active.getPointAtLength((i / N) * total);
      samples.push([pt.x, pt.y]);
    }
    // Fraction of the path at which the truck reaches each city on the route.
    const cityFrac = ids.map((id) => {
      const c = cityById.get(id);
      let best = 0, bestD = Infinity;
      samples.forEach(([x, y], i) => {
        const d2 = (x - c.x) ** 2 + (y - c.y) ** 2;
        if (d2 < bestD) { bestD = d2; best = i; }
      });
      return best / N;
    });
    cityFrac[0] = 0;
    cityFrac[cityFrac.length - 1] = 1;

    const between = ['Sahiwal', 'Multan', 'Rahim Yar Khan', 'Sukkur', 'Hyderabad'];

    // Truck marker
    const truck = svgEl('g', { id: 'map-truck', class: 'map-truck' });
    const pulse = svgEl('circle', { r: 15, fill: '#FFB81F', class: 'map-shipment-pulse' });
    const body = svgEl('g', { transform: 'translate(0 0)' });
    body.appendChild(svgEl('rect', { x: -15, y: -8, width: 21, height: 12, rx: 2.5, fill: '#FFB81F', stroke: '#1A1A16', 'stroke-width': 1.2 }));
    body.appendChild(svgEl('path', { d: 'M6 -6h6.5l5.5 6v4H6z', fill: '#F7F1E3', stroke: '#1A1A16', 'stroke-width': 1.2, 'stroke-linejoin': 'round' }));
    body.appendChild(svgEl('circle', { cx: -8.5, cy: 4.5, r: 3.1, fill: '#1A1A16' }));
    body.appendChild(svgEl('circle', { cx: -8.5, cy: 4.5, r: 1.2, fill: '#F7F1E3' }));
    body.appendChild(svgEl('circle', { cx: 9.5, cy: 4.5, r: 3.1, fill: '#1A1A16' }));
    body.appendChild(svgEl('circle', { cx: 9.5, cy: 4.5, r: 1.2, fill: '#F7F1E3' }));
    truck.append(pulse, body);
    gShipment.appendChild(truck);

    const statusText = $('#map-status-text');
    const statusDot = pulse; // reuse pulse colour semantics only; status dot is HTML
    let lastStatus = '';
    let lastCity = -1;

    const pointAt = (frac) => {
      const f = Math.max(0, Math.min(1, frac)) * N;
      const i = Math.min(N - 1, Math.floor(f));
      const t = f - i;
      const a = samples[i], b = samples[i + 1];
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    };

    const setStatus = (text) => {
      if (text !== lastStatus && statusText) { statusText.textContent = text; lastStatus = text; }
    };

    const setCity = (idx) => {
      if (idx === lastCity) return;
      cityEls.forEach((el) => el.classList.remove('is-hub'));
      // highlight the city just passed / arrived at
      const cur = cityById.get(ids[Math.min(idx, ids.length - 1)]);
      const el = cur && cityEls.get(cur.id);
      if (el) el.classList.add('is-hub');
      lastCity = idx;
    };

    const renderAt = (p) => {
      const [x, y] = pointAt(p);
      const [ax, ay] = pointAt(Math.min(1, p + 0.012));
      const [bx, by] = pointAt(Math.max(0, p - 0.012));
      const angle = (Math.atan2(ay - by, ax - bx) * 180) / Math.PI;
      truck.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
      body.setAttribute('transform', `rotate(${angle.toFixed(1)})`);
      done.setAttribute('stroke-dashoffset', String(100 - p * 100));

      // current city = last city whose fraction <= p
      let ci = 0;
      for (let i = 0; i < cityFrac.length; i++) if (p >= cityFrac[i] - 0.012) ci = i;
      setCity(ci);

      if (p >= 1) setStatus('Delivered · Karachi');
      else if (p < 0.025) setStatus('Leaving Lahore · N-5');
      else {
        const seg = Math.min(between.length - 1, Math.max(0, ci));
        setStatus(`In transit · N-5 near ${between[seg]}`);
      }
    };

    if (reduceMotion) {
      renderAt(0.56);
      return;
    }

    const TRAVEL_MS = 17000;
    const HOLD_MS = 2800;
    let start = null;
    let rafId = 0;
    let playing = false;

    const frame = (now) => {
      // Hold the shipment in place while the visitor has paused motion.
      if (document.documentElement.classList.contains('motion-paused')) {
        start = null;
        rafId = requestAnimationFrame(frame);
        return;
      }
      if (start === null) start = now;
      const elapsed = now - start;
      if (elapsed < TRAVEL_MS) {
        renderAt(elapsed / TRAVEL_MS);
      } else if (elapsed < TRAVEL_MS + HOLD_MS) {
        renderAt(1);
      } else {
        start = now;
        renderAt(0);
      }
      rafId = requestAnimationFrame(frame);
    };

    const play = () => {
      if (playing) return;
      playing = true;
      start = null;
      rafId = requestAnimationFrame(frame);
    };
    const pause = () => {
      playing = false;
      cancelAnimationFrame(rafId);
    };

    // Only animate while the hero map is actually on screen.
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver((entries) => {
        entries.forEach((entry) => (entry.isIntersecting ? play() : pause()));
      }, { threshold: 0.05 });
      io.observe(svg);
    } else {
      play();
    }

    // Static first paint so the truck is never at 0,0 before the first frame.
    renderAt(0);
  }

  /* ======================================================================
     Tracking lookup
     ====================================================================== */
  const SAMPLE_TRACKING_ID = 'RS-2601-04817';

  const fmtDay = (d) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  const fmtTime = (d) => d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const fmtDayTime = (d) => `${fmtDay(d)}, ${fmtTime(d)}`;

  function buildSampleTracking() {
    const now = Date.now();
    const H = 3600 * 1000;
    const steps = [
      { title: 'Booking confirmed', meta: `Lahore booking office · ${fmtDayTime(new Date(now - 30 * H))}`, state: 'done' },
      { title: 'Picked up — Lahore', meta: `Sundar Industrial Estate · ${fmtDayTime(new Date(now - 26 * H))}`, state: 'done' },
      { title: 'Checked in — Multan hub', meta: `Seal intact, weight verified · ${fmtDayTime(new Date(now - 15 * H))}`, state: 'done' },
      { title: 'In transit — N-5 near Sukkur', meta: `Last GPS update ${fmtTime(new Date(now - 0.25 * H))}`, state: 'current' },
      { title: 'Out for delivery — Karachi', meta: `Expected ${fmtDayTime(new Date(now + 10 * H))}`, state: 'pending' },
      { title: 'Delivered — Karachi', meta: `Expected ${fmtDayTime(new Date(now + 14 * H))}`, state: 'pending' },
    ];
    return {
      id: SAMPLE_TRACKING_ID,
      status: 'In transit',
      statusClass: 'is-transit',
      from: 'Lahore',
      to: 'Karachi',
      summary: [
        ['Service', 'Full truckload (FTL)'],
        ['Cargo', '18 tons · textile bales'],
        ['Vehicle', 'Shahzore M-420 · TLA-4821'],
        ['ETA', fmtDayTime(new Date(now + 14 * H))],
      ],
      steps,
    };
  }

  const TRACKING_DB = { [SAMPLE_TRACKING_ID]: buildSampleTracking() };

  function initTracking() {
    const form = $('#track-form');
    if (!form) return;
    const input = $('#track-input');
    const field = $('.track-field', form);
    const result = $('#track-result');
    const sampleBtn = $('#track-sample');
    const errorEl = $('#track-error');

    const showMessage = (text) => {
      result.innerHTML = '';
      const p = document.createElement('p');
      p.className = 'track-msg';
      p.setAttribute('role', 'alert');
      p.textContent = text;
      result.appendChild(p);
    };

    const setInvalid = (msg) => {
      field.classList.toggle('is-invalid', Boolean(msg));
      input.setAttribute('aria-invalid', msg ? 'true' : 'false');
      if (errorEl) { errorEl.textContent = msg || ''; errorEl.hidden = !msg; }
    };

    const renderCard = (s) => {
      result.innerHTML = '';
      const card = document.createElement('article');
      card.className = 'track-card';

      const top = document.createElement('div');
      top.className = 'track-card-top';
      const id = document.createElement('p');
      id.className = 'track-id';
      id.textContent = s.id;
      const badge = document.createElement('span');
      badge.className = `track-badge ${s.statusClass}`;
      badge.textContent = s.status;
      top.append(id, badge);

      const route = document.createElement('p');
      route.className = 'track-route';
      route.append(document.createTextNode(s.from), ' ');
      const arrow = svgEl('svg', { viewBox: '0 0 24 12', width: 24, height: 12, 'aria-hidden': 'true' });
      arrow.appendChild(svgEl('path', { d: 'M1 6h20M16 1l5 5-5 5', fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
      route.append(arrow, ' ', document.createTextNode(s.to));

      const summary = document.createElement('dl');
      summary.className = 'track-summary';
      s.summary.forEach(([k, v]) => {
        const wrap = document.createElement('div');
        const dt = document.createElement('dt'); dt.textContent = k;
        const dd = document.createElement('dd'); dd.style.display = 'inline'; dd.style.margin = '0 0 0 .35rem'; dd.textContent = v;
        // keep key and value inline: <dt>Key</dt><dd>Value</dd> inside a flex div
        wrap.style.display = 'flex'; wrap.style.gap = '.1rem';
        dt.style.color = 'var(--ink-soft)';
        dd.style.color = 'var(--ink)'; dd.style.fontWeight = '700';
        wrap.append(dt, dd);
        summary.appendChild(wrap);
      });

      const timeline = document.createElement('ol');
      timeline.className = 'track-timeline';
      s.steps.forEach((st) => {
        const li = document.createElement('li');
        li.className = `track-step is-${st.state}`;
        const dot = document.createElement('span'); dot.className = 'track-step-dot'; dot.setAttribute('aria-hidden', 'true');
        const body = document.createElement('div');
        const title = document.createElement('p'); title.className = 'track-step-title'; title.textContent = st.title;
        const meta = document.createElement('p'); meta.className = 'track-step-meta'; meta.textContent = st.meta;
        if (st.state === 'current') title.textContent = st.title + ' — current';
        body.append(title, meta);
        li.append(dot, body);
        timeline.appendChild(li);
      });

      card.append(top, route, summary, timeline);
      result.appendChild(card);
    };

    const lookup = (raw) => {
      const value = raw.trim().toUpperCase();
      if (!value) {
        setInvalid('Enter a tracking number to see where your shipment is.');
        showMessage('Enter a tracking number to see where your shipment is.');
        input.focus();
        return;
      }
      if (!/^RS-\d{4}-\d{5}$/.test(value)) {
        setInvalid('Tracking numbers look like RS-2601-04817.');
        showMessage('That doesn’t look like a Rasta tracking number. It should look like RS-2601-04817.');
        input.focus();
        return;
      }
      const record = TRACKING_DB[value];
      if (!record) {
        setInvalid('');
        showMessage(`We couldn’t find a shipment with the number ${value}. Check the number on your booking confirmation, or call our dispatch desk on 021 3456 7890.`);
        return;
      }
      setInvalid('');
      input.value = value;
      renderCard(record);
    };

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      lookup(input.value);
    });

    input.addEventListener('input', () => {
      if (field.classList.contains('is-invalid')) setInvalid('');
    });

    if (sampleBtn) {
      sampleBtn.addEventListener('click', () => {
        input.value = SAMPLE_TRACKING_ID;
        lookup(SAMPLE_TRACKING_ID);
        const card = $('.track-card', result);
        if (card) card.setAttribute('tabindex', '-1');
      });
    }
  }

  /* ======================================================================
     Home process — pinned scroll steps
     On desktop the section sticks to the screen while its tall wrapper is
     scrolled. Scroll progress picks the active step and scrubs the 20s road
     animation frame by frame, so the truck, reach stacker and dust move in
     time with the steps. After step 4 the page scrolls on normally.
     ====================================================================== */
  function initHomeProcess() {
    const pin = $('#process-pin');
    const section = $('#process');
    const steps = $$('.home-process-steps .step');
    if (!pin || !section || !steps.length) return;

    const counter = $('.process-counter-current', pin);
    const hint = $('.process-hint', pin);
    const notice = window.matchMedia('(prefers-reduced-motion: reduce)');
    const mq = window.matchMedia('(min-width: 1024px) and (min-height: 640px) and (prefers-reduced-motion: no-preference)');
    const DURATION_MS = 20000;

    let pinned = false;
    let anims = [];
    let current = -1;
    let ticking = false;

    const setStep = (index) => {
      const i = Math.max(0, Math.min(steps.length - 1, index));
      if (i === current) return;
      current = i;
      steps.forEach((step, n) => {
        const on = n === i;
        step.classList.toggle('is-active', on);
        if (on) step.setAttribute('aria-current', 'step');
        else step.removeAttribute('aria-current');
      });
      if (counter) counter.textContent = String(i + 1).padStart(2, '0');
      if (hint) hint.textContent = i === steps.length - 1 ? 'Scroll to continue' : 'Scroll for the next step';
    };

    const collectAnimations = () => $$('.process-scene, .process-truck-unit, .process-container-img, .process-dust')
      .flatMap((el) => (el.getAnimations ? el.getAnimations() : []))
      .filter((a) => a.animationName && a.animationName.indexOf('process-') === 0);

    const holdAnimations = () => {
      anims.forEach((a) => { a.pause(); });
    };

    const apply = () => {
      ticking = false;
      if (!pinned) return;
      const distance = pin.offsetHeight - window.innerHeight;
      const rect = pin.getBoundingClientRect();
      const progress = distance > 0 ? Math.min(1, Math.max(0, -rect.top / distance)) : 0;
      const time = progress * DURATION_MS;
      anims.forEach((a) => {
        if (a.playState !== 'paused') a.pause();
        a.currentTime = time;
      });
      setStep(Math.floor(progress * steps.length));
    };

    const requestApply = () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(apply);
    };

    const enable = () => {
      pinned = true;
      pin.classList.add('is-pinned');
      anims = collectAnimations();
      holdAnimations();
      current = -1;
      apply();
    };

    const disable = () => {
      pinned = false;
      pin.classList.remove('is-pinned');
      anims.forEach((a) => { a.play(); });
      anims = [];
      current = -1;
      setStep(0);
    };

    // Slides step 1 in as soon as the section reaches the screen.
    if ('IntersectionObserver' in window) {
      const reveal = new IntersectionObserver((entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        pin.classList.add('is-live');
        reveal.disconnect();
      }, { threshold: 0.35 });
      reveal.observe(section);
    } else {
      pin.classList.add('is-live');
    }

    window.addEventListener('scroll', requestApply, { passive: true });
    window.addEventListener('resize', () => { if (pinned) requestApply(); }, { passive: true });
    window.addEventListener('load', () => {
      if (!pinned) return;
      anims = collectAnimations();
      holdAnimations();
      requestApply();
    });

    // The pause-motion button toggles a class on <html>; keep the scrub paused.
    if ('MutationObserver' in window) {
      new MutationObserver(() => { if (pinned) holdAnimations(); })
        .observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    }

    // Clicking a step scrolls straight to that part of the pinned run.
    steps.forEach((step, i) => {
      const button = $('button', step);
      if (!button) return;
      button.addEventListener('click', () => {
        if (!pinned) { setStep(i); return; }
        const top = pin.getBoundingClientRect().top + window.scrollY;
        const distance = pin.offsetHeight - window.innerHeight;
        window.scrollTo({ top: top + distance * ((i + 0.5) / steps.length), behavior: 'smooth' });
      });
    });

    const sync = () => { if (mq.matches) enable(); else disable(); };
    if (mq.addEventListener) mq.addEventListener('change', sync);
    else if (mq.addListener) mq.addListener(sync);
    if (notice && notice.addEventListener) notice.addEventListener('change', sync);

    sync();
  }

  function initQuoteForm() {
    const form = $('#quote-form');
    if (!form) return;

    const steps = $$('.form-step', form);
    const progressLabel = $('#progress-label');
    const progressFill = $('#progress-fill');
    const success = $('#form-success');
    const progress = $('.form-progress', form);
    const STEP_LABELS = ['Step 1 of 3 · Your cargo', 'Step 2 of 3 · Pickup & contact', 'Step 3 of 3 · Review & send'];

    // Populate city dropdowns from the map data (regular cities only, alphabetical).
    const cities = (window.RASTA_GEO && window.RASTA_GEO.cities ? window.RASTA_GEO.cities : [])
      .filter((c) => !c.wp)
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name));
    ['#q-from', '#q-to'].forEach((sel) => {
      const select = $(sel);
      if (!select) return;
      cities.forEach((c) => {
        const opt = document.createElement('option');
        opt.value = c.name;
        opt.textContent = c.name;
        select.appendChild(opt);
      });
    });

    // Pickup date cannot be in the past.
    const todayISO = () => {
      const d = new Date();
      const p = (n) => String(n).padStart(2, '0');
      return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
    };
    const dateInput = $('#q-date');
    if (dateInput) dateInput.min = todayISO();

    let current = 1;

    const showStep = (n) => {
      current = n;
      steps.forEach((fs) => fs.classList.toggle('is-active', Number(fs.dataset.step) === n));
      if (progressLabel) progressLabel.textContent = STEP_LABELS[n - 1];
      if (progressFill) progressFill.style.width = `${(n / steps.length) * 100}%`;
      const active = steps[n - 1];
      const focusable = active && $('select, input, button', active);
      if (focusable) focusable.focus({ preventScroll: false });
    };

    // --- Validation helpers ---
    const setError = (input, message) => {
      const field = input.closest('.field');
      const err = document.getElementById(`err-${input.id}`);
      if (field) field.classList.toggle('is-invalid', Boolean(message));
      input.setAttribute('aria-invalid', message ? 'true' : 'false');
      if (err) { err.textContent = message || ''; err.hidden = !message; }
      if (message) {
        input.setAttribute('aria-describedby', err.id);
      } else {
        input.removeAttribute('aria-describedby');
      }
      return !message;
    };

    const validators = {
      'q-service': () => {
        const el = $('#q-service');
        return setError(el, el.value ? '' : 'Choose the service you need.');
      },
      'q-from': () => {
        const el = $('#q-from');
        return setError(el, el.value ? '' : 'Select the pickup city.');
      },
      'q-to': () => {
        const el = $('#q-to');
        const from = $('#q-from');
        if (!el.value) return setError(el, 'Select the delivery city.');
        if (from.value && from.value === el.value) return setError(el, 'Pickup and delivery cities need to be different.');
        return setError(el, '');
      },
      'q-weight': () => {
        const el = $('#q-weight');
        if (el.value === '') return setError(el, '');
        const num = Number(el.value);
        if (!Number.isFinite(num) || num <= 0) return setError(el, 'Enter a weight greater than 0, or leave it blank.');
        if (num > 200) return setError(el, 'For loads over 200 tons, call our project desk on 021 3456 7890.');
        return setError(el, '');
      },
      'q-date': () => {
        const el = $('#q-date');
        if (!el.value) return setError(el, 'Choose a pickup date.');
        if (el.value < todayISO()) return setError(el, 'Choose today or a later date.');
        return setError(el, '');
      },
      'q-name': () => {
        const el = $('#q-name');
        const v = el.value.trim();
        if (!v) return setError(el, 'Tell us who we should ask for.');
        if (v.length < 2) return setError(el, 'Enter your full name.');
        return setError(el, '');
      },
      'q-phone': () => {
        const el = $('#q-phone');
        const digits = el.value.replace(/\D/g, '');
        if (!el.value.trim()) return setError(el, 'Add a phone number so the dispatcher can call you back.');
        if (digits.length < 10 || digits.length > 13) return setError(el, 'Enter a valid phone number, e.g. 0300 1234567.');
        return setError(el, '');
      },
    };

    const validateStep = (n) => {
      const fields = $$('input, select', steps[n - 1]).filter((el) => validators[el.id]);
      let firstBad = null;
      fields.forEach((el) => { if (!validators[el.id]() && !firstBad) firstBad = el; });
      if (firstBad) { firstBad.focus(); return false; }
      return true;
    };

    // Clear an error as soon as the person fixes the field.
    form.addEventListener('input', (e) => {
      const v = validators[e.target.id];
      if (v && e.target.closest('.field')?.classList.contains('is-invalid')) v();
    });
    form.addEventListener('change', (e) => {
      const v = validators[e.target.id];
      if (v && e.target.closest('.field')?.classList.contains('is-invalid')) v();
      // Re-check delivery city when pickup changes.
      if (e.target.id === 'q-from' && $('#q-to').value) validators['q-to']();
    });

    // --- Review step ---
    const buildReview = () => {
      const list = $('#review-list');
      list.innerHTML = '';
      const val = (id) => $(`#${id}`).value.trim();
      const dateVal = val('q-date');
      let dateText = dateVal;
      if (dateVal) {
        const d = new Date(`${dateVal}T00:00:00`);
        if (!Number.isNaN(d.getTime())) dateText = d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
      }
      const rows = [
        ['Service', val('q-service')],
        ['Route', `${val('q-from')} → ${val('q-to')}`],
        ['Weight', val('q-weight') ? `${val('q-weight')} tons` : 'Not specified'],
      ];
      if (val('q-goods')) rows.push(['Goods', val('q-goods')]);
      rows.push(['Pickup date', dateText]);
      rows.push(['Contact', `${val('q-name')} · ${val('q-phone')}`]);
      if (val('q-company')) rows.push(['Company', val('q-company')]);
      rows.forEach(([k, v]) => {
        const row = document.createElement('div');
        const dt = document.createElement('dt'); dt.textContent = k;
        const dd = document.createElement('dd'); dd.textContent = v;
        row.append(dt, dd);
        list.appendChild(row);
      });
    };

    const makeRef = () => {
      const d = new Date();
      const ym = `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}`;
      let n = Math.floor(Math.random() * 9000) + 1000;
      if (window.crypto && window.crypto.getRandomValues) {
        const buf = new Uint32Array(1);
        window.crypto.getRandomValues(buf);
        n = 1000 + (buf[0] % 9000);
      }
      return `RQ-${ym}-${n}`;
    };

    // --- Navigation ---
    form.addEventListener('click', (e) => {
      const next = e.target.closest('[data-next]');
      const back = e.target.closest('[data-back]');
      if (next) {
        if (!validateStep(current)) return;
        if (current === 2) buildReview();
        showStep(Math.min(steps.length, current + 1));
      } else if (back) {
        showStep(Math.max(1, current - 1));
      }
    });

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!validateStep(1)) { showStep(1); return; }
      if (!validateStep(2)) { showStep(2); return; }
      const submitBtn = $('button[type="submit"]', form);
      const original = submitBtn.textContent;
      submitBtn.disabled = true;
      submitBtn.textContent = 'Sending…';
      // No backend is connected yet — simulate the round trip.
      window.setTimeout(() => {
        const name = $('#q-name').value.trim().split(/\s+/)[0];
        const ref = makeRef();
        // Keep the request on this device so the admin dashboard can list it.
        try {
          const key = 'rasta_quotes';
          const list = JSON.parse(window.localStorage.getItem(key) || '[]');
          if (Array.isArray(list)) {
            list.unshift({
              ref,
              service: $('#q-service').value,
              from: $('#q-from').value,
              to: $('#q-to').value,
              weight: $('#q-weight').value,
              goods: $('#q-goods').value.trim(),
              date: $('#q-date').value,
              name: $('#q-name').value.trim(),
              phone: $('#q-phone').value.trim(),
              company: $('#q-company').value.trim(),
              createdAt: new Date().toISOString(),
              status: 'New',
            });
            window.localStorage.setItem(key, JSON.stringify(list.slice(0, 50)));
          }
        } catch (err) { /* storage is optional */ }
        $('#success-title').textContent = `Thanks, ${name}. Your request is with our dispatchers.`;
        $('#success-text').textContent = `We’ll call ${$('#q-phone').value.trim()} within two hours (Mon–Sat, 9am–8pm) with a fixed rate for ${$('#q-from').value} → ${$('#q-to').value}. Your reference is ${ref}.`;
        steps.forEach((fs) => fs.classList.remove('is-active'));
        if (progress) progress.hidden = true;
        success.hidden = false;
        success.focus();
        submitBtn.disabled = false;
        submitBtn.textContent = original;
        form.dataset.sent = 'true';
      }, 650);
    });

    $('#quote-reset')?.addEventListener('click', () => {
      form.reset();
      delete form.dataset.sent;
      steps.forEach((fs) => {
        fs.querySelectorAll('.is-invalid').forEach((el) => el.classList.remove('is-invalid'));
        fs.querySelectorAll('.field-error').forEach((el) => { el.hidden = true; el.textContent = ''; });
        fs.querySelectorAll('[aria-invalid]').forEach((el) => el.removeAttribute('aria-invalid'));
      });
      success.hidden = true;
      if (progress) progress.hidden = false;
      showStep(1);
    });
  }

  /* ======================================================================
     Hero stats — numbers shuffle, then settle on the real values
     ====================================================================== */
  function initHeroStats() {
    const stats = $('.hero-stats');
    const dds = $$('.hero-facts dd');
    if (!stats || !dds.length || reduceMotion) return;

    const items = dds.map((dd, index) => ({ dd, target: dd.textContent.trim(), index }));
    const randomDigits = (text) => text.replace(/\d/g, () => String(Math.floor(Math.random() * 10)));
    let played = false;

    const play = () => {
      if (played) return;
      played = true;

      // Wait for the page loader to finish so the user sees the shuffle.
      const startDelay = $('#page-loader') ? 3950 : 300;

      window.setTimeout(() => {
        items.forEach(({ dd, target, index }) => {
          const duration = 1300 + index * 220;
          const started = performance.now();
          dd.classList.add('is-rolling');
          dd.setAttribute('aria-label', target);

          const tick = () => {
            const progress = Math.min(1, (performance.now() - started) / duration);
            if (progress < 1) {
              if (progress < 0.78) {
                dd.textContent = randomDigits(target);
              } else {
                // Settle the characters from left to right.
                const k = Math.ceil(((progress - 0.78) / 0.22) * target.length);
                dd.textContent = target.slice(0, k) + randomDigits(target.slice(k));
              }
              window.setTimeout(tick, 55 + progress * 110);
            } else {
              dd.textContent = target;
              dd.classList.remove('is-rolling');
              dd.classList.add('is-settled');
              window.setTimeout(() => {
                dd.classList.remove('is-settled');
                dd.removeAttribute('aria-label');
              }, 550);
            }
          };
          tick();
        });
      }, startDelay);
    };

    const inView = () => {
      const rect = stats.getBoundingClientRect();
      return rect.top < window.innerHeight && rect.bottom > 0;
    };

    if (inView() || !('IntersectionObserver' in window)) {
      play();
      return;
    }

    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          play();
          io.disconnect();
        }
      });
    }, { threshold: 0.3 });
    io.observe(stats);
  }

  /* ======================================================================
     Boot
     ====================================================================== */
  const yearEl = $('#year');
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  initPageLoader();
  initHeroStats();
  initPageMotion();
  initScrollSpy();
  initMap();
  initTracking();
  initHomeProcess();
  initQuoteForm();
  $$('.road-track').forEach((roadTrack) => {
    const roadSet = $('.road-truck-set', roadTrack);
    if (roadSet && !$('.road-truck-set-copy', roadTrack)) {
      const copy = roadSet.cloneNode(true);
      copy.classList.add('road-truck-set-copy');
      copy.setAttribute('aria-hidden', 'true');
      roadTrack.appendChild(copy);
    }
  });
})();
