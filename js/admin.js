/* ==========================================================================
   Rasta Logistics — admin dashboard (demo data, client side only)
   ========================================================================== */
(() => {
  'use strict';

  const SESSION_KEY = 'rasta_session';
  const QUOTES_KEY = 'rasta_quotes';

  // --- Sign-in guard ------------------------------------------------------
  let session = null;
  try {
    session = JSON.parse(window.localStorage.getItem(SESSION_KEY) || 'null')
      || JSON.parse(window.sessionStorage.getItem(SESSION_KEY) || 'null');
  } catch (e) { session = null; }
  if (!session) {
    window.location.replace('login.html');
    return;
  }

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const esc = (value) => String(value == null ? '' : value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // --- Demo shipments -----------------------------------------------------
  const STATUS_CLASS = { 'In transit': 'pill-transit', Delivered: 'pill-ok', Delayed: 'pill-warn' };
  const shipments = [
    { ref: 'RS-2612-04821', from: 'Karachi', to: 'Lahore', service: 'Full truckload (FTL)', driver: 'Imran Khan · TLA-4821', eta: '27 Dec, 14:00', status: 'In transit' },
    { ref: 'RS-2612-04817', from: 'Lahore', to: 'Karachi', service: 'Full truckload (FTL)', driver: 'Shahzore M-420 · TLA-4821', eta: '27 Dec, 10:30', status: 'In transit' },
    { ref: 'RS-2612-04808', from: 'Multan', to: 'Islamabad', service: 'Cold chain / reefer', driver: 'Adnan Ali · RFR-1092', eta: '26 Dec, 19:00', status: 'Delivered' },
    { ref: 'RS-2612-04801', from: 'Faisalabad', to: 'Karachi', service: 'Part load / consolidated', driver: 'Waqas Ahmed · BX-7730', eta: '27 Dec, 08:00', status: 'In transit' },
    { ref: 'RS-2612-04796', from: 'Gwadar', to: 'Sukkur', service: 'China–Pakistan / port clearance', driver: 'Naveed Ullah · TR-5502', eta: '28 Dec, 16:00', status: 'In transit' },
    { ref: 'RS-2612-04788', from: 'Peshawar', to: 'Lahore', service: 'Full truckload (FTL)', driver: 'Rashid Mehmood · TLA-3388', eta: '26 Dec, 20:30', status: 'Delayed' },
    { ref: 'RS-2612-04773', from: 'Islamabad', to: 'Gilgit', service: 'Part load / consolidated', driver: 'Zubair Shah · BX-2210', eta: '28 Dec, 12:00', status: 'In transit' },
    { ref: 'RS-2612-04765', from: 'Quetta', to: 'Karachi', service: 'Project cargo / heavy', driver: 'Faisal Iqbal · LB-9004', eta: '26 Dec, 15:30', status: 'Delivered' },
    { ref: 'RS-2612-04758', from: 'Sialkot', to: 'Lahore', service: 'Cold chain / reefer', driver: 'Kamran Butt · RFR-1104', eta: '27 Dec, 09:00', status: 'In transit' },
    { ref: 'RS-2612-04749', from: 'Hyderabad', to: 'Sukkur', service: 'Part load / consolidated', driver: 'Tariq Javed · BX-6651', eta: '27 Dec, 11:30', status: 'Delivered' },
  ];

  const SAMPLE_QUOTES = [
    { ref: 'RQ-2612-4820', name: 'Ayesha Siddiqui', company: 'Sunrise Pharma', phone: '0300 1234567', service: 'Cold chain / reefer', from: 'Lahore', to: 'Islamabad', weight: '6', date: '2026-12-28', status: 'New' },
    { ref: 'RQ-2612-4817', name: 'Bilal Ahmed', company: 'Indus Foods', phone: '0321 9876543', service: 'Full truckload (FTL)', from: 'Multan', to: 'Karachi', weight: '18', date: '2026-12-29', status: 'New' },
  ];

  // --- State --------------------------------------------------------------
  let currentView = 'overview';
  let shipmentFilter = 'all';
  let query = '';

  // --- Header bits --------------------------------------------------------
  const userName = $('#admin-user-name');
  if (userName && session.name) userName.textContent = session.name;
  const dateEl = $('#admin-date');
  if (dateEl) {
    dateEl.textContent = new Date().toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  }

  // --- Tables -------------------------------------------------------------
  const pill = (status) =>
    `<span class="pill ${STATUS_CLASS[status] || 'pill-transit'}">${esc(status)}</span>`;

  const statusSelect = (status) => {
    const opts = ['In transit', 'Delivered', 'Delayed']
      .map((s) => `<option${s === status ? ' selected' : ''}>${s}</option>`).join('');
    return `<span class="pill ${STATUS_CLASS[status] || 'pill-transit'}"><select class="pill-select" aria-label="Shipment status">${opts}</select></span>`;
  };

  const shipmentRow = (s) => `
    <tr>
      <td class="cell-ref">${esc(s.ref)}</td>
      <td><strong>${esc(s.from)}</strong> → ${esc(s.to)}</td>
      <td class="cell-muted">${esc(s.service)}</td>
      <td class="cell-muted">${esc(s.driver)}</td>
      <td>${esc(s.eta)}</td>
      <td>${statusSelect(s.status)}</td>
    </tr>`;

  const matches = (s) => {
    if (!query) return true;
    const hay = `${s.ref} ${s.from} ${s.to} ${s.service} ${s.driver} ${s.status}`.toLowerCase();
    return hay.includes(query);
  };

  function renderShipments() {
    const recentBody = $('#recent-body');
    if (recentBody) recentBody.innerHTML = shipments.slice(0, 5).map(shipmentRow).join('');

    const body = $('#shipments-body');
    if (!body) return;
    const rows = shipments.filter((s) =>
      (shipmentFilter === 'all' || s.status === shipmentFilter) && matches(s));
    body.innerHTML = rows.map(shipmentRow).join('');
    const empty = $('#shipments-empty');
    if (empty) empty.hidden = rows.length > 0;
    const count = $('#nav-shipments-count');
    if (count) count.textContent = String(shipments.length);
  }

  function getQuotes() {
    let saved = [];
    try {
      const raw = JSON.parse(window.localStorage.getItem(QUOTES_KEY) || '[]');
      if (Array.isArray(raw)) saved = raw;
    } catch (e) { saved = []; }
    return [...saved, ...SAMPLE_QUOTES];
  }

  function renderQuotes() {
    const body = $('#quotes-body');
    if (!body) return;
    const all = getQuotes();
    const rows = all.filter((q) => {
      if (!query) return true;
      const hay = `${q.ref} ${q.name} ${q.company || ''} ${q.from} ${q.to} ${q.service} ${q.phone || ''}`.toLowerCase();
      return hay.includes(query);
    });
    body.innerHTML = rows.map((q) => `
      <tr>
        <td class="cell-ref">${esc(q.ref)}</td>
        <td><strong>${esc(q.name)}</strong>${q.company ? `<br><span class="cell-muted">${esc(q.company)}</span>` : ''}</td>
        <td><strong>${esc(q.from)}</strong> → ${esc(q.to)}</td>
        <td class="cell-muted">${esc(q.service)}</td>
        <td>${esc(q.date || '—')}</td>
        <td><span class="pill pill-new">${esc(q.status || 'New')}</span></td>
      </tr>`).join('');
    const empty = $('#quotes-empty');
    if (empty) empty.hidden = rows.length > 0;
    const count = $('#nav-quotes-count');
    if (count) count.textContent = String(all.length);
    const stat = $('#stat-quotes');
    if (stat) { stat.dataset.count = String(SAMPLE_QUOTES.length + all.length - SAMPLE_QUOTES.length); stat.textContent = String(all.length); }
    const fresh = $('#stat-quotes-new');
    if (fresh) fresh.textContent = `${Math.max(0, all.length - SAMPLE_QUOTES.length)} new`;
  }

  // Status change (event delegation on both tables)
  document.addEventListener('change', (event) => {
    const select = event.target.closest('.pill-select');
    if (!select) return;
    const tr = select.closest('tr');
    const ref = tr && tr.querySelector('.cell-ref') ? tr.querySelector('.cell-ref').textContent.trim() : '';
    const record = shipments.find((s) => s.ref === ref);
    if (!record) return;
    record.status = select.value;
    const chip = select.closest('.pill');
    if (chip) chip.className = `pill ${STATUS_CLASS[record.status] || 'pill-transit'}`;
    if (currentView === 'shipments') renderShipments();
    else renderRecentOnly();
  });

  function renderRecentOnly() {
    const recentBody = $('#recent-body');
    if (recentBody) recentBody.innerHTML = shipments.slice(0, 5).map(shipmentRow).join('');
  }

  // --- Views --------------------------------------------------------------
  const VIEW_META = {
    overview: ['Overview', 'Demo data · everything below is a preview for this project.'],
    shipments: ['Shipments', 'All loads on the board. Change a status to update the demo.'],
    quotes: ['Quote requests', 'Requests sent from the website contact form on this device.'],
    fleet: ['Fleet', 'Vehicle types, payloads and how many units are busy right now.'],
    customers: ['Customers', 'Top accounts and their main lanes.'],
  };

  const sidebar = $('#admin-sidebar');
  const scrim = $('#admin-scrim');
  const setSidebar = (open) => {
    if (!sidebar) return;
    sidebar.classList.toggle('is-open', open);
    if (scrim) scrim.hidden = !open;
    document.body.classList.toggle('nav-open', open);
  };

  function setView(name) {
    if (!VIEW_META[name]) return;
    currentView = name;
    $$('.admin-nav-btn').forEach((btn) => {
      const active = btn.dataset.view === name;
      btn.classList.toggle('is-active', active);
      if (active) btn.setAttribute('aria-current', 'page'); else btn.removeAttribute('aria-current');
    });
    $$('.admin-view').forEach((view) => {
      const active = view.dataset.view === name;
      view.classList.toggle('is-active', active);
      view.hidden = !active;
    });
    const title = $('#view-title');
    const sub = $('#view-sub');
    if (title) title.textContent = VIEW_META[name][0];
    if (sub) sub.textContent = VIEW_META[name][1];
    if (name === 'overview') {
      renderRecentOnly();
      countUp();
    }
    setSidebar(false);
  }

  function countUp() {
    if (reduceMotion) return;
    $$('.admin-view[data-view="overview"] [data-count]').forEach((el) => {
      const target = parseFloat(el.dataset.count);
      const decimals = Number(el.dataset.decimals || 0);
      if (!Number.isFinite(target)) return;
      const start = performance.now();
      const duration = 900;
      const step = (now) => {
        const t = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - t, 3);
        el.textContent = (target * eased).toFixed(decimals);
        if (t < 1) window.requestAnimationFrame(step);
      };
      window.requestAnimationFrame(step);
    });
  }

  // --- Events -------------------------------------------------------------
  $$('.admin-nav-btn').forEach((btn) => btn.addEventListener('click', () => setView(btn.dataset.view)));
  $$('[data-goto]').forEach((btn) => btn.addEventListener('click', () => setView(btn.dataset.goto)));

  const filters = $('#shipment-filters');
  if (filters) {
    filters.addEventListener('click', (event) => {
      const chip = event.target.closest('.filter-chip');
      if (!chip) return;
      shipmentFilter = chip.dataset.status || 'all';
      $$('.filter-chip', filters).forEach((c) => c.classList.toggle('is-active', c === chip));
      renderShipments();
    });
  }

  const search = $('#admin-search');
  if (search) {
    search.addEventListener('input', () => {
      query = search.value.trim().toLowerCase();
      renderShipments();
      renderQuotes();
    });
  }

  const logout = $('#logout');
  if (logout) {
    logout.addEventListener('click', () => {
      try {
        window.localStorage.removeItem(SESSION_KEY);
        window.sessionStorage.removeItem(SESSION_KEY);
      } catch (e) { /* ignore */ }
      window.location.replace('login.html');
    });
  }

  const sideOpen = $('#side-open');
  const sideClose = $('#side-close');
  if (sideOpen) sideOpen.addEventListener('click', () => setSidebar(true));
  if (sideClose) sideClose.addEventListener('click', () => setSidebar(false));
  if (scrim) scrim.addEventListener('click', () => setSidebar(false));

  // --- Boot ---------------------------------------------------------------
  renderShipments();
  renderQuotes();
  countUp();
  const year = new Date().getFullYear();
  const footYear = $('#admin-year');
  if (footYear) footYear.textContent = String(year);
})();
