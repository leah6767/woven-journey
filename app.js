(function () {
  'use strict';
  const S = window.Sadu, W = window.Weaver;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clone = o => JSON.parse(JSON.stringify(o));
  const PRESENT = /[?&]present=1/.test(location.search);
  const COUNTRIES = ['Afghanistan','Algeria','Argentina','Australia','Austria','Bahrain','Bangladesh','Belgium','Brazil','Canada','Chile','China','Colombia','Denmark','Egypt','Ethiopia','Finland','France','Germany','Ghana','Greece','Hungary','India','Indonesia','Iran','Iraq','Ireland','Italy','Japan','Jordan','Kazakhstan','Kenya','Kuwait','Lebanon','Malaysia','Mexico','Morocco','Nepal','Netherlands','New Zealand','Nigeria','Norway','Oman','Pakistan','Palestine','Philippines','Poland','Portugal','Qatar','Romania','Russia','Saudi Arabia','Singapore','South Africa','South Korea','Spain','Sri Lanka','Sudan','Sweden','Switzerland','Syria','Thailand','Tunisia','Turkey','Ukraine','United Arab Emirates','United Kingdom','United States','Uzbekistan','Vietnam','Yemen'];
  const PATHS = {
    before:   { label: 'Order before my visit', note: 'Collect it at the festival. Needs an order cutoff.' },
    festival: { label: 'Order at the festival', note: 'Pay there; it is woven afterwards and shipped to your home.' }
  };

  /* ================= storage (falls back to memory if the browser blocks it) ================= */
  const KEYS = { orders: 'wj2_orders', weaver: 'wj2_weaver', feedback: 'wj2_feedback' };
  const mem = {};
  const store = {
    get(k, d) { if (k in mem) return clone(mem[k]); try { const v = localStorage.getItem(k); if (v != null) return JSON.parse(v); } catch (e) { /* blocked */ } return d; },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); delete mem[k]; } catch (e) { mem[k] = clone(v); } },
    del(k) { delete mem[k]; try { localStorage.removeItem(k); } catch (e) { /* blocked */ } }
  };
  const getOrders = () => store.get(KEYS.orders, []);
  const saveOrders = a => store.set(KEYS.orders, a);
  function updateOrder(id, fn) {
    const a = getOrders(), i = a.findIndex(o => o.id === id);
    if (i < 0) return null;
    a[i] = fn(a[i]); saveOrders(a); return a[i];
  }
  function getProfile() {
    const d = W.defaultProfile(), p = store.get(KEYS.weaver, null);
    if (!p) return d;
    return { name: p.name || d.name, rates: Object.assign(d.rates, p.rates), capacity: Object.assign(d.capacity, p.capacity),
             stock: Array.isArray(p.stock) && p.stock.length === d.stock.length ? p.stock : d.stock };
  }
  const saveProfile = p => store.set(KEYS.weaver, p);

  /* ================= small helpers ================= */
  const pad = n => String(n).padStart(2, '0');
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  const fmtDay = iso => iso ? new Date(iso + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '';
  const fmtTime = iso => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const money = n => W.CURRENCY + ' ' + Math.round(n).toLocaleString('en-US');
  const PRODUCT = k => (S.PRODUCTS[k] || {}).label || k;
  const stationNames = ids => ids.map(id => S.STATION_BY_ID[id] ? S.STATION_BY_ID[id].label : id);
  const patternOf = (t, design) => S.generate(Object.assign({}, (design || t).journey, { product: (design || t).product }));
  let toastTimer = null;
  function toast(msg) { const el = $('toast'); el.textContent = msg; el.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('on'), 3200); }

  /* ================= drawing ================= */
  // Paints any design onto a canvas, with fringe: a wall rug has fringe top and bottom, a runner left and right.
  function paintRug(cv, p, product, o) {
    o = o || {};
    const cell = o.cell || 12, fr = o.fringe == null ? Math.round(cell * 1.15) : o.fringe;
    const lay = S.layout(p, product), w = lay.W * cell, h = lay.H * cell, runner = product === 'runner';
    cv.width = runner ? w + fr * 2 : w; cv.height = runner ? h : h + fr * 2;
    const ox = runner ? fr : 0, oy = runner ? 0 : fr, g = cv.getContext('2d');
    g.clearRect(0, 0, cv.width, cv.height);
    if (fr > 0) {
      g.strokeStyle = p.palette[2]; g.lineWidth = Math.max(1, cell / 6);
      const step = Math.max(2, Math.round(cell * 0.5)), jit = cell / 12;
      if (runner) for (let y = 2, i = 0; y < h; y += step, i++) { const j = (((i * 7) % 5) - 2) * jit;
        g.beginPath(); g.moveTo(fr, y); g.lineTo(0, y + j); g.stroke(); g.beginPath(); g.moveTo(fr + w, y); g.lineTo(fr * 2 + w, y + j); g.stroke(); }
      else for (let x = 2, i = 0; x < w; x += step, i++) { const j = (((i * 7) % 5) - 2) * jit;
        g.beginPath(); g.moveTo(x, fr); g.lineTo(x + j, 0); g.stroke(); g.beginPath(); g.moveTo(x, fr + h); g.lineTo(x + j, fr * 2 + h); g.stroke(); }
    }
    const tex = cell >= 6;
    for (let y = 0; y < lay.H; y++) for (let x = 0; x < lay.W; x++) {
      g.fillStyle = p.palette[lay.grid[y][x]]; g.fillRect(ox + x * cell, oy + y * cell, cell, cell);
      if (tex) { g.fillStyle = 'rgba(0,0,0,.14)'; g.fillRect(ox + x * cell, oy + y * cell + cell - 2, cell, 2);
                 g.fillStyle = 'rgba(255,255,255,.06)'; g.fillRect(ox + x * cell + cell - 2, oy + y * cell, 2, cell); }
    }
    return lay;
  }
  function motifThumb(p, band) {
    const cv = document.createElement('canvas'), z = 4, mid = Math.floor(p.W / 2), half = band.kind === 'stop' ? 9 : 14;
    const rows = p.grid.slice(band.start, band.end + 1).map(r => r.slice(mid - half, mid + half + 1));
    cv.width = rows[0].length * z; cv.height = rows.length * z;
    const g = cv.getContext('2d');
    rows.forEach((r, y) => r.forEach((v, x) => { g.fillStyle = p.palette[v]; g.fillRect(x * z, y * z, z, z); }));
    return cv;
  }
  const bandTitle = (b, p) => b.kind === 'stop' ? b.station + ' · ' + b.name
    : b.kind === 'camel' ? p.camels + ' camel' + (p.camels === 1 ? '' : 's') + ' met' + (p.camels > p.woven ? ' (' + p.woven + ' woven)' : '')
    : b.kind === 'interest' ? 'Interest · ' + b.name : b.kind === 'home' ? 'Home band · ' + b.name : 'Signature';
  const bandText = b => b.kind === 'camel' ? 'One camel motif for each camel met.' : b.meaning;
  function fillMotifList(el, p) {
    el.innerHTML = '';
    let camelDone = false;
    p.bands.filter(b => ['stop', 'camel', 'interest', 'home', 'signature'].includes(b.kind)).forEach(b => {
      if (b.kind === 'camel') { if (camelDone) return; camelDone = true; }
      const d = document.createElement('div'); d.className = 'motif';
      d.appendChild(motifThumb(p, b));
      const t = document.createElement('div'); t.innerHTML = '<b></b><span></span>';
      t.firstChild.textContent = bandTitle(b, p); t.lastChild.textContent = bandText(b);
      d.appendChild(t); el.appendChild(d);
    });
  }

  // woven strips for the masthead, footer and the card that comes with a piece
  function drawStrip(cv, spec, cell) {
    const w = Math.max(240, cv.parentElement ? cv.parentElement.clientWidth : window.innerWidth), pal = S.PALETTES.winter;
    const cols = Math.ceil(w / cell), rows = [];
    spec.forEach(sp => {
      if (sp.m === 'checker') rows.push(Array.from({ length: cols }, (_, x) => (x % 2 ? sp.c[0] : sp.c[1])));
      else if (sp.m === 'solid') rows.push(new Array(cols).fill(sp.c[0]));
      else { const m = S.MOTIFS[sp.m];
        m.tile.forEach(line => rows.push(Array.from({ length: cols }, (_, x) => { const ch = line[x % m.p]; return ch === '#' ? sp.c[0] : ch === '+' ? sp.c[1] : 0; })));
      }
    });
    cv.width = cols * cell; cv.height = rows.length * cell;
    const g = cv.getContext('2d');
    rows.forEach((r, y) => r.forEach((v, x) => { g.fillStyle = pal[v]; g.fillRect(x * cell, y * cell, cell, cell); }));
  }
  const STRIP = [{ m: 'solid', c: [1] }, { m: 'solid', c: [2] }, { m: 'solid', c: [1] }, { m: 'solid', c: [0] },
    { m: 'chevron', c: [3, 2] }, { m: 'solid', c: [0] }, { m: 'checker', c: [1, 2] }, { m: 'solid', c: [0] },
    { m: 'diamond', c: [1, 2] }, { m: 'solid', c: [0] }, { m: 'checker', c: [1, 2] }];
  const STRIP_SMALL = [{ m: 'solid', c: [1] }, { m: 'solid', c: [2] }, { m: 'solid', c: [1] }, { m: 'solid', c: [0] }, { m: 'chevron', c: [3, 2] }, { m: 'solid', c: [0] }, { m: 'checker', c: [1, 2] }];
  const drawStrips = () => { drawStrip($('stripTop'), STRIP, 4); drawStrip($('stripBottom'), STRIP.slice().reverse(), 4);
    document.querySelectorAll('.pcard canvas.strip').forEach(c => drawStrip(c, STRIP_SMALL, 4)); };

  /* ================= routing and navigation ================= */
  const VIEWS = ['visitor', 'orders', 'weaver'];
  let view = 'visitor', focusOrder = null;
  function go(v, id) { if (id) focusOrder = id; if (location.hash === '#' + v) route(); else location.hash = '#' + v; }
  function route() {
    const h = (location.hash || '#visitor').slice(1);
    view = VIEWS.includes(h) ? h : 'visitor';
    VIEWS.forEach(v => { $('view-' + v).hidden = v !== view; });
    document.body.dataset.view = view;
    document.querySelectorAll('#nav a').forEach(a => a.classList.toggle('on', a.dataset.v === view));
    renderCurrent(); drawStrips();
    document.title = { visitor: 'Woven Journey: design your piece', orders: 'Woven Journey: my order', weaver: 'Woven Journey: weaver' }[view];
    window.scrollTo(0, 0);
  }
  function renderBadges() {
    const all = getOrders();
    const w = all.filter(o => o.status === 'submitted').length, v = all.filter(o => o.mine && (o.status === 'quoted' || o.status === 'changes_proposed')).length;
    [['bdWeaver', w], ['bdOrders', v]].forEach(([id, n]) => { $(id).textContent = n; $(id).classList.toggle('zero', !n); });
  }
  function renderCurrent() {
    renderBadges();
    if (view === 'visitor') refresh();
    else if (view === 'orders') renderOrders();
    else renderWeaver();
  }
  window.addEventListener('hashchange', route);
  window.addEventListener('storage', e => { if (e.key && e.key.indexOf('wj2_') === 0 && view !== 'visitor') renderCurrent(); else renderBadges(); });

  /* ================= VISITOR: DESIGN ================= */
  const state = { stops: [], camels: 0, trail: [], walking: false, interests: [], homeSymbol: null, c1: 0, c2: 1, product: 'wall', path: 'festival' };
  $('date').value = today();
  $('countries').innerHTML = COUNTRIES.map(c => '<option value="' + c + '">').join('');

  function makeChip(parent, label, onClick) {
    const b = document.createElement('button'); b.className = 'chip'; b.type = 'button'; b.textContent = label;
    b.addEventListener('click', onClick); parent.appendChild(b); return b;
  }
  const chipLabel = (b, text, n) => { b.innerHTML = ''; if (n) { const s = document.createElement('span'); s.className = 'n'; s.textContent = n; b.appendChild(s); } b.appendChild(document.createTextNode(text)); };

  S.STATIONS.forEach(s => {
    const b = makeChip($('chips'), s.label, () => {
      if (state.walking) return;
      const i = state.stops.indexOf(s.id);
      if (i >= 0) state.stops.splice(i, 1); else state.stops.push(s.id);
      state.trail = []; refresh();
    });
    b.dataset.id = s.id;
  });
  S.INTEREST_KEYS.forEach(k => {
    const b = makeChip($('interestChips'), S.MOTIFS[k].name, () => {
      const i = state.interests.indexOf(k);
      if (i >= 0) state.interests.splice(i, 1); else if (state.interests.length < 3) state.interests.push(k);
      refresh();
    });
    b.dataset.k = k;
  });
  S.INTEREST_KEYS.concat(['diamond', 'chevron']).forEach(k => {
    const b = makeChip($('homeChips'), S.MOTIFS[k].name, () => { state.homeSymbol = state.homeSymbol === k ? null : k; refresh(); });
    b.dataset.k = k;
  });
  [['sw1', 'c1'], ['sw2', 'c2']].forEach(([id, key]) => S.GUEST_COLOURS.forEach((c, i) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'sw'; b.style.background = c.hex; b.title = c.name; b.setAttribute('aria-label', c.name + ' for ' + key);
    b.addEventListener('click', () => { state[key] = i; refresh(); }); b.dataset.i = i; $(id).appendChild(b);
  }));
  function buildOptions() {
    const prods = $('products'); prods.innerHTML = '';
    Object.entries(S.PRODUCTS).forEach(([k, p]) => {
      const l = document.createElement('label'); l.className = 'opt'; l.dataset.k = k;
      l.innerHTML = '<input type="radio" name="product"><span class="shape ' + (k === 'wall' ? 'p' : 'l') + '"></span><span><b></b><small></small></span>';
      l.querySelector('b').textContent = p.label;
      l.querySelector('small').textContent = k === 'wall' ? 'Hangs on a wall. Your journey reads top to bottom.' : 'Lies on a table. Your journey runs along its length.';
      l.querySelector('input').addEventListener('change', () => { state.product = k; refresh(); });
      prods.appendChild(l);
    });
    S.COMING_LATER.forEach(name => {
      const l = document.createElement('label'); l.className = 'opt off';
      l.innerHTML = '<input type="radio" disabled><span><b></b><small>Coming later</small></span>'; l.querySelector('b').textContent = name; prods.appendChild(l);
    });
    const paths = $('paths'); paths.innerHTML = '';
    Object.entries(PATHS).forEach(([k, p]) => {
      const l = document.createElement('label'); l.className = 'opt'; l.dataset.k = k;
      l.innerHTML = '<input type="radio" name="path"><span><b></b><small></small></span>';
      l.querySelector('b').textContent = p.label; l.querySelector('small').textContent = p.note;
      l.querySelector('input').addEventListener('change', () => {
        state.path = k;
        // collecting at the festival needs a future visit date: suggest an example one instead of leaving a dead end
        if (k === 'before' && $('date').value <= today()) { $('date').value = W.addDays(today(), 75); $('window').dataset.example = '1'; }
        refresh();
      });
      paths.appendChild(l);
    });
  }
  $('camPlus').onclick = () => { state.camels = Math.min(99, state.camels + 1); refresh(); };
  $('camMinus').onclick = () => { state.camels = Math.max(0, state.camels - 1); refresh(); };
  $('reset').onclick = () => { if (state.walking) return; state.stops = []; state.camels = 0; state.trail = []; refresh(); };
  ['name', 'origin', 'date', 'request'].forEach(id => $(id).addEventListener('input', () => { if (id === 'date') delete $('window').dataset.example; refresh(); }));

  $('walk').onclick = () => {
    if (state.walking) return;
    const trail = S.simulateTrail(S.randomRoute(), 12);
    state.stops = []; state.camels = 0; state.trail = [];
    state.walking = true; $('walk').disabled = true; $('walk').textContent = 'Walking…';
    let i = 0;
    const timer = setInterval(() => {
      for (let k = 0; k < 2 && i < trail.length; k++, i++) {
        const p = trail[i]; state.trail.push(p);
        const st = S.stationAt(p, 40);
        if (st && !state.stops.includes(st.id)) { state.stops.push(st.id); if (st.camels) state.camels += 1 + Math.floor(Math.random() * 3); }
      }
      refresh();
      if (i >= trail.length) { clearInterval(timer); state.walking = false; $('walk').disabled = false; $('walk').textContent = 'Simulate another walk'; }
    }, 40);
  };

  function proj(lat, lon) {
    const dx = (lon - S.ORIGIN.lon) * S.M_PER_DEG_LON, dy = (lat - S.ORIGIN.lat) * S.M_PER_DEG_LAT;
    return [200 + (dx - 50) * 0.36, 150 - (dy - 50) * 0.36];
  }
  function drawMap() {
    let h = '';
    if (state.trail.length > 1)
      h += '<polyline fill="none" stroke="#a3281f" stroke-width="2" stroke-dasharray="4 3" points="' + state.trail.map(p => proj(p.lat, p.lon).map(v => v.toFixed(1)).join(',')).join(' ') + '"/>';
    S.STATIONS.forEach(s => {
      const [x, y] = proj(s.lat, s.lon), i = state.stops.indexOf(s.id), on = i >= 0;
      h += '<rect x="' + (x - (on ? 9 : 6)) + '" y="' + (y - (on ? 9 : 6)) + '" width="' + (on ? 18 : 12) + '" height="' + (on ? 18 : 12) + '" transform="rotate(45 ' + x + ' ' + y + ')" fill="' + (on ? '#c98a2b' : '#fbf5e6') + '" stroke="#1b1511" stroke-width="1.5"/>';
      if (on) h += '<text x="' + x + '" y="' + (y + 4) + '" text-anchor="middle" font-size="11" font-weight="700" font-family="system-ui">' + (i + 1) + '</text>';
      h += '<text x="' + x + '" y="' + (s.dy >= 300 ? y - 16 : y + 24) + '" text-anchor="middle" font-size="9.5" font-family="system-ui" fill="#2a1d14">' + s.label + '</text>';
    });
    if (state.trail.length) { const [x, y] = proj(state.trail[state.trail.length - 1].lat, state.trail[state.trail.length - 1].lon); h += '<circle cx="' + x + '" cy="' + y + '" r="4" fill="#a3281f"/>'; }
    $('map').innerHTML = h;
  }

  let current = null;
  function journey() {
    return { name: $('name').value, origin: $('origin').value, date: $('date').value, stops: state.stops.slice(), camels: state.camels, product: state.product,
      interests: state.interests.slice(), home: state.homeSymbol ? { symbol: state.homeSymbol, c1: state.c1, c2: state.c2 } : null, request: $('request').value.trim() };
  }
  const win = () => S.orderWindow({ path: state.path, product: state.product, visitDate: $('date').value, today: today() });

  function paintControls() {
    document.querySelectorAll('#chips .chip').forEach(b => { const i = state.stops.indexOf(b.dataset.id); b.classList.toggle('on', i >= 0); chipLabel(b, S.STATION_BY_ID[b.dataset.id].label, i >= 0 ? i + 1 : 0); });
    document.querySelectorAll('#interestChips .chip').forEach(b => b.classList.toggle('on', state.interests.includes(b.dataset.k)));
    document.querySelectorAll('#homeChips .chip').forEach(b => b.classList.toggle('on', state.homeSymbol === b.dataset.k));
    [['sw1', 'c1'], ['sw2', 'c2']].forEach(([id, key]) => document.querySelectorAll('#' + id + ' .sw').forEach(b => b.classList.toggle('on', +b.dataset.i === state[key])));
    document.querySelectorAll('#products .opt[data-k]').forEach(l => { l.classList.toggle('sel', l.dataset.k === state.product); l.querySelector('input').checked = l.dataset.k === state.product; });
    document.querySelectorAll('#paths .opt[data-k]').forEach(l => { l.classList.toggle('sel', l.dataset.k === state.path); l.querySelector('input').checked = l.dataset.k === state.path; });
    $('camN').textContent = state.camels;
    const tip = $('visitTip');
    tip.hidden = state.path !== 'before';
    tip.textContent = 'Ordering before your visit: your real journey cannot be part of it yet. Choose the places you plan to go, or leave them out and it will be based on you and your interests.';
    const w = win(), el = $('window');
    el.className = 'tip';
    const ph = '<span class="ph">placeholder</span>';
    if (state.path === 'festival') {
      el.innerHTML = 'Order at the festival and it is woven afterwards, then shipped to ' + esc($('origin').value || 'your home') + '. Weaving time, shipping cost and customs are confirmed by the weaver after review. ' + ph;
    } else if (w.missingDate) {
      el.classList.add('warn'); el.textContent = 'Choose your visit date in step 1 so we can work out the order cutoff.';
    } else if (w.ok) {
      el.classList.add('good');
      el.innerHTML = (el.dataset.example ? 'We set an example visit date (' + fmtDay($('date').value) + '). Change it to yours in step 1. ' : '') +
        'Order by <b>' + fmtDay(w.cutoff) + '</b> (' + w.daysLeft + ' day' + (w.daysLeft === 1 ? '' : 's') + ' left) to collect it at the festival on ' + fmtDay($('date').value) + '. Based on ' + w.leadDays + ' days weaving + ' + w.bufferDays + ' days buffer. ' + ph + ' The weaver confirms the real date when she reviews it.';
    } else {
      el.classList.add('warn');
      el.innerHTML = 'The cutoff for collecting at the festival was <b>' + fmtDay(w.cutoff) + '</b>, so it is too late for this date. Choose a later visit date, or "Order at the festival" and we ship it home. ' + ph;
    }
    $('order').disabled = !w.ok;
  }
  function refresh() {
    current = S.generate(journey());
    paintControls(); drawMap();
    const runner = state.product === 'runner', lay = paintRug($('rug'), current, state.product, { cell: 12 });
    $('rug').style.width = Math.min($('rug').width, runner ? 980 : 540) + 'px';
    $('rugwrap').classList.toggle('table', runner);
    $('rugwrap').querySelector('.rod').style.width = runner ? '0' : Math.min($('rug').width, 540) + 24 + 'px';
    fillMotifList($('card'), S.generate(Object.assign(journey(), { product: 'wall' })));   // thumbnails always show motifs upright
    $('rugmeta').textContent = PRODUCT(state.product) + ' · pattern ' + S.patternHash(current).toUpperCase() + ' · ' + lay.W + ' × ' + lay.H + ' cells · ' +
      current.season + ' palette · ' + state.stops.length + ' place' + (state.stops.length === 1 ? '' : 's') + ', ' + state.camels + ' camel' + (state.camels === 1 ? '' : 's');
  }
  function download(name, blob) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  $('dlpng').onclick = () => $('rug').toBlob(b => download('woven-journey-' + (($('name').value || 'guest').replace(/[^\w]+/g, '-').toLowerCase()) + '-' + state.product + '-' + S.patternHash(current) + '.png', b));

  const orderMsg = (t, cls) => { const el = $('orderMsg'); el.hidden = !t; el.className = 'tip ' + (cls || 'warn'); el.textContent = t || ''; };
  ['email', 'ordernote'].forEach(id => $(id).addEventListener('input', () => orderMsg('')));
  $('order').onclick = () => {
    const contact = $('email').value.trim(), w = win(), j = journey();
    if (!contact) { orderMsg('Add an email or phone number so the weaver can reach you.'); $('email').focus(); return; }
    if (!w.ok) { orderMsg('This visit date is past the order cutoff. Pick a later date or order at the festival.'); return; }
    if (!j.stops.length && !j.interests.length && !j.home) { orderMsg('Add a place, an interest or a home symbol first.'); return; }
    const t = W.newTicket({ journey: j, product: state.product, path: state.path, contact, note: $('ordernote').value.trim(), mine: true, orderCutoff: w.cutoff });
    const all = getOrders(); all.push(t); saveOrders(all);
    orderMsg('');
    toast('Request ' + t.id + ' sent to a weaver');
    go('orders', t.id);
  };

  /* feedback form (testers) */
  function feedback() {
    const radio = n => { const e = document.querySelector('input[name=' + n + ']:checked'); return e ? e.value : null; };
    return { at: new Date().toISOString(), role: $('role').value.trim(), understood_1to5: radio('u') && +radio('u'), would_order: radio('o'),
      preferred_way: radio('p'), confusing: $('fb1').value.trim(), would_buy_if: $('fb2').value.trim(),
      visit: { stops: state.stops.length, camels: state.camels, interests: state.interests.length, home_band: !!state.homeSymbol, product: state.product },
      pattern: S.patternHash(current).toUpperCase() };
  }
  const say = (id, t) => { $(id).hidden = false; $(id).textContent = t; };
  $('fbsave').onclick = () => {
    const f = feedback();
    if (!f.role || !f.would_order || !f.understood_1to5) return say('fbok', 'Please fill in your role and the first two questions.');
    const all = store.get(KEYS.feedback, []); all.push(f); store.set(KEYS.feedback, all);
    say('fbok', 'Saved on this device. Thank you! Please also press "Copy feedback" and send it to the team.');
    $('fbout').hidden = false; $('fbout').textContent = JSON.stringify(f, null, 2);
  };
  $('fbcopy').onclick = () => {
    const txt = JSON.stringify(feedback(), null, 2);
    $('fbout').hidden = false; $('fbout').textContent = txt;
    (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(
      () => say('fbok', 'Copied. Paste it into a message to the team.'),
      () => say('fbok', 'Could not copy automatically. Select the text below and copy it.'));
  };

  /* ================= shared order pieces ================= */
  const PILL_V = { submitted: 'Waiting for the weaver', quoted: 'Quote ready: your approval', changes_proposed: 'Weaver suggests changes', approved: 'Approved: deposit paid', weaving: 'Being woven', ready: 'Ready', declined: 'Declined by the weaver', cancelled: 'Cancelled' };
  const PILL_W = { submitted: 'New request', quoted: 'Quote sent', changes_proposed: 'Changes sent', approved: 'Approved: start weaving', weaving: 'Weaving', ready: 'Done', declined: 'Declined', cancelled: 'Cancelled' };
  const pill = (s, side) => '<span class="pill ' + s + '">' + esc((side === 'w' ? PILL_W : PILL_V)[s]) + '</span>';
  const histHTML = t => '<ul class="history">' + t.history.slice().reverse().map(h => '<li><b>' + esc(fmtTime(h.at)) + '</b> · ' + (h.who === 'weaver' ? 'Weaver' : 'Visitor') + ': ' + esc(h.text) + '</li>').join('') + '</ul>';
  function linesHTML(q) {
    return '<table class="lines">' + q.lines.map(l => '<tr><td>' + esc(l.label) + (l.detail ? '<small>' + esc(l.detail) + '</small>' : '') + '</td><td>' + (l.amount < 0 ? '−' : '') + esc(money(Math.abs(l.amount))) + '</td></tr>').join('') +
      '<tr class="total"><td>Total</td><td>' + esc(money(q.total)) + '</td></tr></table>';
  }
  function pieceCardHTML(t) {
    const p = patternOf(t), seen = new Set();
    const items = p.bands.filter(b => ['stop', 'interest', 'home', 'camel'].includes(b.kind)).filter(b => { if (b.kind === 'camel') { if (seen.has('c')) return false; seen.add('c'); } return true; });
    return '<div class="pcard"><canvas class="strip" aria-hidden="true"></canvas><div class="in"><h6>Woven for ' + esc(t.visitor.name) + '</h6>' +
      '<div class="note" style="margin:0 0 6px">' + esc(PRODUCT(t.product)) + ' · pattern ' + esc(t.patternHash.toUpperCase()) + ' · woven by <b>' + esc(t.weaverName || 'an Al Dhafra weaver') + '</b></div>' +
      '<div>' + items.map(b => '<div style="margin:2px 0"><b>' + esc(bandTitle(b, p)) + '</b>: ' + esc(bandText(b)) + '</div>').join('') + '</div></div></div>';
  }
  const doneBy = t => t.quote ? fmtDay(t.quote.finish) : '';

  /* ================= VISITOR: MY ORDER ================= */
  function renderOrders() {
    const el = $('view-orders'), mine = getOrders().filter(t => t.mine).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    let h = '<div class="page-title"><h2>My order</h2><button class="alt" data-act="new">Design another piece</button></div>' +
      '<p class="note" style="margin:0 0 12px">This is what you see after you send a request: the weaver\'s reply, the price, and each step until your piece is ready.</p>';
    if (!mine.length) {
      h += '<section class="empty"><h2 style="justify-content:center">No order yet</h2><p>Design your piece, send it to a weaver, and her reply will appear here.</p><button data-act="new">Design your piece</button></section>';
    }
    mine.forEach(t => {
      const table = t.product === 'runner', cur = { submitted: 1, quoted: 2, changes_proposed: 2, approved: 3, weaving: 3, ready: 5 }[t.status];
      const names = ['Request sent', 'Weaver reviews', 'You approve', 'Weaving', t.path === 'before' ? 'Ready to collect' : 'Shipped'];
      const stepsHTML = cur == null ? '' : '<ol class="steps">' + names.map((n, i) => '<li class="' + (i < cur ? 'done' : i === cur ? 'now' : '') + '">' + esc(n) + '</li>').join('') + '</ol>';
      let reply = '';
      if (t.status === 'submitted') reply = '<div class="reply grey"><h5>Waiting for the weaver</h5>A weaver will read your request, check the design and the dates, and reply with a price. You do not need to do anything yet.</div>';
      if (t.status === 'quoted') reply = '<div class="reply"><h5>' + esc(t.weaverName) + ' accepted your design</h5>' +
        (t.quote.note ? '<p style="margin:0 0 8px">&ldquo;' + esc(t.quote.note) + '&rdquo;</p>' : '') + linesHTML(t.quote) +
        '<p class="note">Deposit to start: <b>' + esc(money(t.quote.deposit)) + '</b> (' + t.quote.depositPct + '%). Estimated ready about <b>' + esc(doneBy(t)) + '</b>. <span class="ph">placeholder rates</span></p>' +
        '<div class="row"><button class="ok-btn" data-act="approve" data-id="' + esc(t.id) + '">Approve and pay deposit (simulated)</button><button class="alt" data-act="cancel" data-id="' + esc(t.id) + '">Cancel request</button></div></div>';
      if (t.status === 'changes_proposed') {
        reply = '<div class="reply"><h5>' + esc(t.weaverName) + ' suggests some changes</h5>' +
          (t.proposal.note ? '<p style="margin:0 0 6px">&ldquo;' + esc(t.proposal.note) + '&rdquo;</p>' : '') +
          '<div class="compare"><figure><figcaption>Your design</figcaption><canvas class="rugc" data-cmp="a" data-id="' + esc(t.id) + '"></canvas></figure>' +
          '<figure><figcaption>Weaver\'s suggestion</figcaption><canvas class="rugc" data-cmp="b" data-id="' + esc(t.id) + '"></canvas></figure></div>' +
          '<ul class="changes">' + t.proposal.changes.map(c => '<li>' + esc(c) + '</li>').join('') + '</ul>' + linesHTML(t.quote) +
          '<p class="note">Deposit to start: <b>' + esc(money(t.quote.deposit)) + '</b>. Estimated ready about <b>' + esc(doneBy(t)) + '</b>. <span class="ph">placeholder rates</span></p>' +
          '<div class="row"><button class="ok-btn" data-act="accept-change" data-id="' + esc(t.id) + '">Accept the changes and pay deposit (simulated)</button><button class="alt" data-act="cancel" data-id="' + esc(t.id) + '">Cancel request</button></div></div>';
      }
      if (t.status === 'approved') reply = '<div class="reply green"><h5>Approved</h5>Deposit of ' + esc(money(t.quote.deposit)) + ' paid (simulated). ' + esc(t.weaverName) + ' will start weaving. Estimated ready about <b>' + esc(doneBy(t)) + '</b>.</div>' + pieceCardHTML(t);
      if (t.status === 'weaving') reply = '<div class="reply green"><h5>Being woven</h5>' + esc(t.weaverName) + ' is weaving your piece by hand. Estimated ready about <b>' + esc(doneBy(t)) + '</b>.</div>' + pieceCardHTML(t);
      if (t.status === 'ready') reply = '<div class="reply green"><h5>' + (t.path === 'before' ? 'Ready to collect at the festival' : 'Packed and on its way to ' + esc(t.visitor.origin || 'you')) + '</h5>' +
        'Your piece is finished. It comes with this card.</div>' + pieceCardHTML(t);
      if (t.status === 'declined') reply = '<div class="reply grey"><h5>The weaver could not take this one</h5><b>' + esc(t.decline.reason) + '.</b> ' + esc(t.decline.note || '') + '<div class="row"><button data-act="new">Design a new piece</button></div></div>';
      if (t.status === 'cancelled') reply = '<div class="reply grey"><h5>Cancelled</h5>This request was cancelled.</div>';
      const ints = (t.journey.interests || []).map(k => S.MOTIFS[k] ? S.MOTIFS[k].name : k);
      h += '<article class="panel order" id="o-' + esc(t.id) + '"><div class="thumb ' + (table ? 'table' : '') + '"><canvas class="rugc" data-thumb="' + esc(t.id) + '"></canvas></div><div>' +
        '<h4>' + esc(PRODUCT(t.product)) + ' for ' + esc(t.visitor.name) + ' ' + pill(t.status, 'v') + '</h4><div class="note" style="margin:0">Request ' + esc(t.id) + ' · sent ' + esc(fmtTime(t.createdAt)) + '</div>' +
        stepsHTML +
        '<dl class="kv"><dt>Getting it</dt><dd>' + esc(t.deliver) + '</dd><dt>Places</dt><dd>' + esc(stationNames(t.journey.stops).join(', ') || 'None') + '</dd><dt>Camels met</dt><dd>' + t.journey.camels + '</dd>' +
        '<dt>Interests</dt><dd>' + esc(ints.join(', ') || 'None') + '</dd>' + (t.journey.home ? '<dt>Home band</dt><dd>' + esc(S.MOTIFS[t.journey.home.symbol].name) + ' in ' + esc(S.GUEST_COLOURS[t.journey.home.c1].name + ' and ' + S.GUEST_COLOURS[t.journey.home.c2].name) + '</dd>' : '') +
        (t.requestOriginal ? '<dt>Your request</dt><dd>&ldquo;' + esc(t.requestOriginal) + '&rdquo;</dd>' : '') + '</dl>' + reply +
        '<details style="margin-top:10px"><summary class="note" style="cursor:pointer">History</summary>' + histHTML(t) + '</details>' +
        '<div class="row"><button class="alt small" data-act="ticket" data-id="' + esc(t.id) + '">Download order ticket</button></div></div></article>';
    });
    el.innerHTML = h;
    mine.forEach(t => {
      const th = el.querySelector('canvas[data-thumb="' + t.id + '"]'); if (th) paintRug(th, patternOf(t), t.product, { cell: 4 });
      const a = el.querySelector('canvas[data-cmp="a"][data-id="' + t.id + '"]'), b = el.querySelector('canvas[data-cmp="b"][data-id="' + t.id + '"]');
      if (a && b && t.proposal) { paintRug(a, patternOf(t), t.product, { cell: 4 }); paintRug(b, patternOf(t, t.proposal), t.proposal.product, { cell: 4 }); }
    });
    drawStrips();
    if (focusOrder) { const n = $('o-' + focusOrder); if (n) n.scrollIntoView({ block: 'start' }); focusOrder = null; }
  }
  $('view-orders').addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const id = b.dataset.id, act = b.dataset.act;
    try {
      if (act === 'new') return go('visitor');
      if (act === 'approve') updateOrder(id, t => W.transition(t, 'approved', 'visitor', 'Approved the design and paid the deposit (simulated)')), toast('Approved. The weaver will start weaving.');
      if (act === 'accept-change') {
        updateOrder(id, t => {
          const n = clone(t); n.journey = clone(n.proposal.journey); n.product = n.proposal.product; n.proposalAccepted = true;
          n.patternHash = S.patternHash(patternOf(n));
          return W.transition(n, 'approved', 'visitor', 'Accepted the weaver\'s changes and paid the deposit (simulated)');
        }); toast('Changes accepted. The weaver will start weaving.');
      }
      if (act === 'cancel') updateOrder(id, t => W.transition(t, 'cancelled', 'visitor', 'Cancelled the request')), toast('Request cancelled.');
      if (act === 'ticket') { const t = getOrders().find(o => o.id === id); download('order-ticket-' + id + '.json', new Blob([JSON.stringify(t, null, 2)], { type: 'application/json' })); return; }
    } catch (err) { toast(err.message); }
    renderCurrent();
  });

  /* ================= WEAVER WORKSPACE ================= */
  const wv = { selected: null, filter: 'open', workFor: null, work: null, price: null, note: '', reviewed: false, reason: 'Fully booked', declineNote: '', profOpen: false };
  const REASONS = ['Fully booked', 'Cannot be woven in time', 'The request cannot be woven', 'Materials not available', 'Other'];
  const PRIO = { submitted: 0, approved: 1, weaving: 2, quoted: 3, changes_proposed: 3, ready: 4, declined: 5, cancelled: 5 };
  const OPEN = ['submitted', 'quoted', 'changes_proposed', 'approved', 'weaving'];
  const designOf = (t, w) => ({ journey: w ? w.journey : t.journey, product: w ? w.product : t.product, path: t.path, visitDate: t.path === 'before' ? t.journey.date : null });
  const sameDesign = (t, w) => JSON.stringify(t.journey) === JSON.stringify(w.journey) && t.product === w.product;
  function selectOrder(id, all) {
    wv.selected = id; const t = (all || getOrders()).find(o => o.id === id);
    wv.workFor = id; wv.work = t ? { journey: clone(t.journey), product: t.product, changes: [] } : null;
    wv.price = null; wv.note = ''; wv.reviewed = false; wv.reason = 'Fully booked'; wv.declineNote = '';
  }
  function buildQuote(ev, price, prof, note) {
    const lines = ev.est.lines.map(l => Object.assign({}, l)), adj = price - ev.est.total;
    if (adj) lines.push({ id: 'adjust', label: 'Weaver adjustment', amount: adj, detail: 'Set by the weaver' });
    return { weaverName: prof.name, lines, total: price, deposit: Math.round(price * prof.rates.depositPct / 100), depositPct: prof.rates.depositPct,
             currency: W.CURRENCY, days: ev.sched.days, start: ev.sched.start, finish: ev.sched.finish, hours: ev.est.hours, note: note || '' };
  }
  const checksHTML = list => '<ul class="checks">' + list.map(c => '<li><span class="ck ' + (c.level || (c.ok ? 'pass' : 'fail')) + '"><i>' + ((c.level || (c.ok ? 'pass' : 'fail')) === 'pass' ? '✓' : (c.level || 'fail') === 'warn' ? '!' : '✕') + '</i></span><span><b>' + esc(c.label) + '</b>' + esc(c.detail) + '</span></li>').join('') + '</ul>';
  const colourSw = i => '<i style="display:inline-block;width:11px;height:11px;background:' + S.GUEST_COLOURS[i].hex + ';border:1px solid rgba(0,0,0,.3);margin:0 3px -1px 2px"></i>' + esc(S.GUEST_COLOURS[i].name);

  function requestHTML(t) {
    const j = t.journey, ints = (j.interests || []).map(k => S.MOTIFS[k] ? S.MOTIFS[k].name : k);
    return '<dl class="kv"><dt>Visitor</dt><dd>' + esc(t.visitor.name) + (t.visitor.origin ? ', from ' + esc(t.visitor.origin) : '') + '</dd>' +
      '<dt>Getting it</dt><dd>' + esc(t.deliver) + '</dd><dt>Places</dt><dd>' + esc(stationNames(j.stops).join(', ') || 'None') + '</dd>' +
      '<dt>Camels met</dt><dd>' + j.camels + '</dd><dt>Interests</dt><dd>' + esc(ints.join(', ') || 'None') + '</dd>' +
      (j.home ? '<dt>Home band</dt><dd>' + esc(S.MOTIFS[j.home.symbol].name) + ' in ' + colourSw(j.home.c1) + ' and ' + colourSw(j.home.c2) + '</dd>' : '') +
      (t.note ? '<dt>Note to you</dt><dd>' + esc(t.note) + '</dd>' : '') + '</dl>' +
      (t.requestOriginal ? '<div class="req">&ldquo;' + esc(t.requestOriginal) + '&rdquo;</div>' : '<div class="note">No extra request from the visitor.</div>');
  }

  function renderWeaver() {
    const el = $('view-weaver'), prof = getProfile(), all = getOrders();
    if (!wv.selected || !all.find(o => o.id === wv.selected)) {
      const first = all.filter(o => OPEN.includes(o.status)).sort((a, b) => PRIO[a.status] - PRIO[b.status] || a.createdAt.localeCompare(b.createdAt))[0] || all[0];
      if (first) selectOrder(first.id, all); else { wv.selected = null; wv.work = null; wv.workFor = null; }
    }
    if (wv.selected && wv.workFor !== wv.selected) selectOrder(wv.selected, all);
    const load = W.activeLoad(all), counts = { n: all.filter(o => o.status === 'submitted').length, p: all.filter(o => o.status === 'approved' || o.status === 'weaving').length, d: all.filter(o => o.status === 'ready').length };
    const list = all.filter(o => wv.filter === 'open' ? OPEN.includes(o.status) : wv.filter === 'done' ? !OPEN.includes(o.status) : true)
      .sort((a, b) => PRIO[a.status] - PRIO[b.status] || a.createdAt.localeCompare(b.createdAt));

    const side = '<aside class="side"><div class="panel"><div class="me"><span class="avatar"><b>' + esc((prof.name || 'W').trim().charAt(0).toUpperCase()) + '</b></span><div><b style="font:700 15px system-ui,sans-serif">' + esc(prof.name) + '</b><div class="note" style="margin:0">Weaver workspace</div></div></div>' +
      '<div class="stats"><div class="stat"><b>' + counts.n + '</b>New</div><div class="stat"><b>' + counts.p + ' / ' + prof.capacity.maxActive + '</b>Weaving</div><div class="stat"><b>' + counts.d + '</b>Done</div></div>' +
      '<div class="tabs">' + [['open', 'Open'], ['done', 'Finished'], ['all', 'All']].map(([k, l]) => '<button data-act="filter" data-k="' + k + '" class="' + (wv.filter === k ? 'on' : '') + '">' + l + '</button>').join('') + '</div>' +
      (list.length ? list.map(o => '<button class="qcard ' + (o.id === wv.selected ? 'sel' : '') + '" data-act="select" data-id="' + esc(o.id) + '"><canvas data-q="' + esc(o.id) + '"></canvas><span><b>' + esc(o.visitor.name) + (o.sample ? '<span class="sample">Sample</span>' : '') + '</b><small>' + esc(PRODUCT(o.product)) + (o.visitor.origin ? ' · ' + esc(o.visitor.origin) : '') + '<br>' + (o.path === 'before' ? 'Collect ' + esc(fmtDay(o.journey.date)) : 'Ship home') + '</small>' + pill(o.status, 'w') + '</span></button>').join('')
        : '<div class="note" style="padding:14px 0">' + (all.length ? 'Nothing here.' : 'No requests yet. A request appears here the moment a visitor sends one. For a demo, open <b>Demo tools</b> and load sample requests.') + '</div>') +
      '</div>' + ratesHTML(prof) + '</aside>';

    const sel = all.find(o => o.id === wv.selected);
    el.innerHTML = '<div class="wv">' + side + '<div id="wvDetail">' + (sel ? detailHTML(sel, prof, all) : '<div class="panel empty"><h2 style="justify-content:center">No request selected</h2><p>When a visitor sends a request, you review it here: the design, a cost estimate, checks and suggestions.</p></div>') + '</div></div>';
    list.forEach(o => { const c = el.querySelector('canvas[data-q="' + o.id + '"]'); if (c) paintRug(c, patternOf(o), o.product, { cell: 2, fringe: 0 }); });
    if (sel) paintDetailCanvases(sel);
    updateButtons();
  }

  function ratesHTML(prof) {
    const r = prof.rates, c = prof.capacity;
    const f = (path, label, val, step) => '<label for="r-' + path + '">' + label + '</label><input id="r-' + path + '" type="number" min="0" step="' + (step || 1) + '" data-prof="' + path + '" value="' + val + '">';
    return '<details class="fold" style="margin-top:12px" ' + (wv.profOpen ? 'open' : '') + ' data-profd><summary>My rates and materials</summary>' +
      '<p class="note">All placeholders. Set your own; every estimate and check updates.</p>' +
      '<label class="f" for="r-name">Your name</label><input id="r-name" type="text" data-prof="name" value="' + esc(prof.name) + '">' +
      '<div class="rates" style="margin-top:8px">' +
      f('rates.hourly', 'Hourly rate (' + W.CURRENCY + ')', r.hourly) + f('rates.cellsPerHour', 'Cells per hour', r.cellsPerHour) + f('rates.secPerChange', 'Seconds per colour change', r.secPerChange, 0.5) +
      f('rates.materialPer1000', 'Materials per 1,000 cells', r.materialPer1000) + f('rates.finishingFee', 'Finishing fee', r.finishingFee) + f('rates.depositPct', 'Deposit %', r.depositPct) + f('rates.cellCm', 'Size of one cell (cm)', r.cellCm, 0.1) +
      f('capacity.hoursPerDay', 'Weaving hours per day', c.hoursPerDay, 0.5) + f('capacity.maxActive', 'Most pieces at once', c.maxActive) + f('capacity.loomMaxCm', 'Loom width (cm)', c.loomMaxCm) + f('capacity.maxLengthCm', 'Longest piece (cm)', c.maxLengthCm) +
      '</div><label class="f">Home colours I have in stock</label><div class="stock">' +
      S.GUEST_COLOURS.map((g, i) => '<label><input type="checkbox" data-stock="' + i + '" ' + (prof.stock[i] ? 'checked' : '') + '><i style="background:' + g.hex + '"></i>' + g.name + '</label>').join('') + '</div></details>';
  }

  function detailHTML(t, prof, all) {
    const ctx = { load: W.activeLoad(all.filter(o => o.id !== t.id)), today: today() };
    const head = '<div class="dhead"><div><h2>' + esc(t.visitor.name) + (t.sample ? '<span class="sample">Sample</span>' : '') + '</h2><div class="sub">' + esc(PRODUCT(t.product)) + ' · ' + esc(t.deliver) + ' · ' + esc(t.id) + '</div></div>' + pill(t.status, 'w') + '</div>';
    if (t.status !== 'submitted') return head + readOnlyHTML(t, prof);

    const work = wv.work, differs = !sameDesign(t, work), design = designOf(t, work);
    const ev = W.evaluate(design, prof, ctx), sugg = W.suggest(design, prof, ctx);
    const price = wv.price != null ? wv.price : ev.est.total, quote = buildQuote(ev, price, prof, wv.note);
    const cand = Object.assign(clone(t), { journey: clone(work.journey), product: work.product, patternHash: S.patternHash(S.generate(Object.assign({}, work.journey, { product: work.product }))), quote, proposalAccepted: differs });
    const ver = W.verifyTicket(cand), hard = ev.checks.some(c => c.level === 'fail') || ver.some(v => !v.ok);
    const hasReq = !!t.requestOriginal, size = ev.metrics.sizeCm;
    const stage = k => '<div class="stage ' + (k === 'runner' ? 'table' : '') + '">';

    const left = '<div class="box"><h3>' + (differs ? 'Visitor\'s design and your version' : 'The design') + '</h3>' +
      (differs ? '<div class="compare"><figure><figcaption>Visitor\'s</figcaption><canvas class="rugc" id="wvA"></canvas></figure><figure><figcaption>Yours</figcaption><canvas class="rugc" id="wvB"></canvas></figure></div>' +
        '<ul class="changes">' + work.changes.map(c => '<li>' + esc(c) + '</li>').join('') + '</ul><div class="row" style="margin-top:8px"><button class="alt small" data-act="reset-work">Back to the visitor\'s design</button></div>'
      : stage(t.product) + '<canvas class="rugc" id="wvB"></canvas></div>') +
      '<div class="meta">' + Math.round(size.short) + ' × ' + Math.round(size.long) + ' cm · ' + ev.metrics.cells.toLocaleString('en-US') + ' cells · pattern ' + esc(S.patternHash(ev.metrics.pattern).toUpperCase()) + '</div>' +
      '<h3>What is on it</h3><div id="wvMotifs"></div></div>';

    const estimate = '<div class="box"><h3>Cost estimate <span class="ph">placeholder rates</span></h3>' + linesHTML(quote) +
      '<div class="row" style="margin-top:8px;align-items:end"><div style="flex:1"><label class="f" style="margin-top:0" for="wvPrice">Your final price (' + W.CURRENCY + ')</label><input id="wvPrice" type="number" min="0" step="5" data-bind="price" value="' + price + '"></div>' +
      '<div class="note" style="flex:1;margin:0">Estimate ' + esc(money(ev.est.total)) + (wv.price != null && wv.price !== ev.est.total ? ' · you changed it by ' + esc(money(wv.price - ev.est.total)) : '') + '<br>Deposit ' + esc(money(quote.deposit)) + ' (' + prof.rates.depositPct + '%)</div></div>' +
      '<div class="note">About ' + ev.est.hours.toFixed(1) + ' weaving hours · ' + ev.sched.days + ' days · ready about <b>' + esc(fmtDay(ev.sched.finish)) + '</b>' + (ctx.load.days ? ' (after ' + ctx.load.days + ' days already queued)' : '') + '</div></div>';

    const checks = '<div class="box"><h3>Checks</h3>' + checksHTML(ev.checks) + '</div>';
    const sugs = sugg.length ? '<div class="box"><h3>Suggested adjustments</h3>' + sugg.map((s, i) => '<div class="sug"><b>' + esc(s.label) + '</b><div class="d">' + esc(s.why) +
      (s.delta && (s.delta.hours < -0.05 || s.delta.total) ? ' ' + (s.delta.hours < -0.05 ? 'Saves ' + (-s.delta.hours).toFixed(1) + ' h' : 'Same weaving time') + (s.delta.total ? ' · price ' + (s.delta.total < 0 ? '−' : '+') + esc(money(Math.abs(s.delta.total))) : ' · same price') + '.' : '') + '</div>' +
      (s.next ? '<button class="small" data-act="apply" data-i="' + i + '">Apply to my version</button>' : '') + '</div>').join('') +
      '<div class="note">Suggestions come from your own stock and timing rules, not from a model.</div></div>' : '';
    const verify = '<div class="box"><h3>Automatic verification (' + ver.filter(v => v.ok).length + ' of ' + ver.length + ' passed)</h3>' + checksHTML(ver) +
      '<div class="note">A separate check rebuilds the design from the order data and re-adds the quote. An AI second reviewer is planned for a later stage.</div></div>';

    const needReq = hasReq ? '<label style="display:flex;gap:8px;align-items:flex-start;font:13px system-ui,sans-serif;margin-top:8px"><input type="checkbox" data-bind="reviewed" ' + (wv.reviewed ? 'checked' : '') + '> I have read the visitor\'s request and my message answers it.</label>' : '';
    const bar = '<div class="actionbar"><h3 style="margin-top:0">Your reply</h3><div class="grid"><div><label class="f" style="margin-top:0" for="wvNote">Message to the visitor' + (hasReq ? ' (required, answer their request)' : ' (optional)') + '</label>' +
      '<textarea id="wvNote" rows="3" data-bind="note" placeholder="e.g. I can weave the falcon in your colours. The plum blossom will be simple, because of the grid.">' + esc(wv.note) + '</textarea>' + needReq + '</div>' +
      '<div><label class="f" style="margin-top:0" for="wvReason">If you cannot take it</label><select id="wvReason" data-bind="reason">' + REASONS.map(r => '<option ' + (wv.reason === r ? 'selected' : '') + '>' + r + '</option>').join('') + '</select></div></div>' +
      '<div class="row"><button id="wvAccept" class="ok-btn" data-act="' + (differs ? 'propose' : 'accept') + '" data-hard="' + (hard ? 1 : 0) + '" data-req="' + (hasReq ? 1 : 0) + '">' + (differs ? 'Send my changes to the visitor' : 'Accept and send quote') + '</button>' +
      '<button class="alt" data-act="decline">Decline this request</button><span class="note" id="wvMsg" style="margin:0"></span></div></div>';

    return head + '<div class="dgrid' + (design.product === 'runner' ? ' rn' : '') + '"><div class="stack">' + left + '</div><div class="stack"><div class="box"><h3>The request</h3>' + requestHTML(t) + '</div>' + estimate + checks + sugs + verify + '</div></div><div style="margin-top:14px">' + bar + '</div>';
  }

  function readOnlyHTML(t, prof) {
    const q = t.quote, table = t.product === 'runner';
    const wait = { quoted: 'Waiting for the visitor to approve the quote.', changes_proposed: 'Waiting for the visitor to answer your suggested changes.', cancelled: 'The visitor cancelled this request.' }[t.status];
    let act = '';
    if (t.status === 'approved') act = '<button class="ok-btn" data-act="start" data-id="' + esc(t.id) + '">Start weaving</button>';
    if (t.status === 'weaving') act = '<button class="ok-btn" data-act="ready" data-id="' + esc(t.id) + '">' + (t.path === 'before' ? 'Mark ready to collect at the festival' : 'Mark packed and shipped') + '</button>';
    const left = '<div class="box"><h3>The design</h3><div class="stage ' + (table ? 'table' : '') + '"><canvas class="rugc" id="wvB"></canvas></div><div class="meta">pattern ' + esc(t.patternHash.toUpperCase()) + '</div>' +
      '<div class="row"><button class="alt small" data-act="chart" data-id="' + esc(t.id) + '">Download weaver\'s chart (CSV)</button></div></div>';
    const right = '<div class="box"><h3>The request</h3>' + requestHTML(t) + '</div>' +
      (q ? '<div class="box"><h3>Agreed quote</h3>' + linesHTML(q) + '<div class="note">Deposit ' + esc(money(q.deposit)) + ' · ready about ' + esc(fmtDay(q.finish)) + (q.note ? '<br>Your message: &ldquo;' + esc(q.note) + '&rdquo;' : '') + '</div></div>' : '') +
      (t.status === 'declined' ? '<div class="box"><h3>Declined</h3><b>' + esc(t.decline.reason) + '.</b> ' + esc(t.decline.note || '') + '</div>' : '') +
      '<div class="box"><h3>History</h3>' + histHTML(t) + '</div>';
    return '<div class="dgrid' + (table ? ' rn' : '') + '"><div class="stack">' + left + '</div><div class="stack">' + (wait ? '<div class="tip">' + wait + '</div>' : '') + (act ? '<div class="actionbar"><div class="row" style="margin:0">' + act + '</div></div>' : '') + right +
      (['approved', 'weaving', 'ready'].includes(t.status) ? '<div class="box"><h3>Card that comes with the piece</h3>' + pieceCardHTML(t) + '</div>' : '') + '</div></div>';
  }

  function paintDetailCanvases(t) {
    const prof = getProfile(), b = $('wvB'), a = $('wvA');
    const work = t.status === 'submitted' ? wv.work : null;
    const design = work || t;
    const runner = design.product === 'runner';
    if (b) { paintRug(b, patternOf(t, design), design.product, { cell: a ? 4 : runner ? 9 : 6 }); }
    if (a) paintRug(a, patternOf(t), t.product, { cell: 4 });
    const m = $('wvMotifs'); if (m) fillMotifList(m, S.generate(Object.assign({}, design.journey, { product: 'wall' })));
    drawStrips();
  }
  function updateButtons() {
    const b = $('wvAccept'); if (!b) return;
    const hard = b.dataset.hard === '1', req = b.dataset.req === '1', msg = $('wvMsg');
    let why = '';
    if (hard) why = 'Resolve the red checks first: apply a suggestion, or decline.';
    else if (req && !wv.note.trim()) why = 'Write a short message that answers the visitor\'s request.';
    else if (req && !wv.reviewed) why = 'Tick the box to confirm you read the request.';
    b.disabled = !!why; msg.textContent = why;
  }

  /* weaver: clicks and edits (one listener for the whole view) */
  const wvEl = $('view-weaver');
  wvEl.addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const act = b.dataset.act, all = getOrders(), prof = getProfile(), t = all.find(o => o.id === (b.dataset.id || wv.selected));
    try {
      if (act === 'select') { selectOrder(b.dataset.id, all); }
      else if (act === 'filter') { wv.filter = b.dataset.k; }
      else if (act === 'reset-work' && t) { selectOrder(t.id, all); }
      else if (act === 'apply' && t) {
        const ctx = { load: W.activeLoad(all.filter(o => o.id !== t.id)), today: today() };
        const s = W.suggest(designOf(t, wv.work), prof, ctx)[+b.dataset.i];
        if (s && s.next) { wv.work = { journey: clone(s.next.journey), product: s.next.product, changes: wv.work.changes.concat([s.label]) }; wv.price = null; }
      }
      else if ((act === 'accept' || act === 'propose') && t) {
        const ctx = { load: W.activeLoad(all.filter(o => o.id !== t.id)), today: today() }, differs = act === 'propose';
        const ev = W.evaluate(designOf(t, wv.work), prof, ctx), q = buildQuote(ev, wv.price != null ? wv.price : ev.est.total, prof, wv.note.trim());
        const cand = Object.assign(clone(t), { journey: clone(wv.work.journey), product: wv.work.product, patternHash: S.patternHash(patternOf(t, wv.work)), quote: q, proposalAccepted: differs });
        if (ev.checks.some(c => c.level === 'fail') || W.verifyTicket(cand).some(v => !v.ok)) throw new Error('A check failed, so nothing was sent.');
        updateOrder(t.id, o => {
          let n = W.transition(o, differs ? 'changes_proposed' : 'quoted', 'weaver', differs ? 'Suggested changes and sent a quote of ' + money(q.total) : 'Accepted the design and sent a quote of ' + money(q.total));
          n.quote = q; n.weaverName = prof.name;
          if (differs) n.proposal = { journey: clone(wv.work.journey), product: wv.work.product, changes: wv.work.changes.slice(), note: wv.note.trim() };
          return n;
        });
        toast(differs ? 'Changes and quote sent to the visitor' : 'Quote sent to the visitor');
        wv.selected = t.id; wv.workFor = null;   // keep showing this order, now read-only
      }
      else if (act === 'decline' && t) {
        updateOrder(t.id, o => { const n = W.transition(o, 'declined', 'weaver', 'Declined: ' + wv.reason); n.decline = { reason: wv.reason, note: wv.note.trim() }; n.weaverName = prof.name; return n; });
        toast('Request declined. The visitor is told why.');
      }
      else if (act === 'start' && t) { updateOrder(t.id, o => W.transition(o, 'weaving', 'weaver', 'Started weaving')); toast('Marked as weaving'); }
      else if (act === 'ready' && t) { updateOrder(t.id, o => W.transition(o, 'ready', 'weaver', o.path === 'before' ? 'Finished: ready to collect at the festival' : 'Finished: packed and shipped')); toast('Marked as ready'); }
      else if (act === 'chart' && t) {
        const p = patternOf(t), lay = S.layout(p, t.product);
        download('weaving-chart-' + t.id + '.csv', new Blob(['# ' + PRODUCT(t.product) + ' for ' + t.visitor.name + '\n# colours: ' + p.palette.map((c, i) => i + '=' + c).join(' ') + '\n' + S.toChartCSV(lay)], { type: 'text/csv' }));
        return;
      }
    } catch (err) { toast(err.message); }
    renderCurrent();
  });
  wvEl.addEventListener('input', e => {
    const k = e.target.dataset && e.target.dataset.bind;
    if (k === 'note') { wv.note = e.target.value; updateButtons(); }
  });
  wvEl.addEventListener('change', e => {
    const d = e.target.dataset || {};
    if (d.bind === 'price') { const v = parseInt(e.target.value, 10); wv.price = isNaN(v) || v < 0 ? null : v; renderCurrent(); }
    else if (d.bind === 'reviewed') { wv.reviewed = e.target.checked; updateButtons(); }
    else if (d.bind === 'reason') { wv.reason = e.target.value; }
    else if (d.prof) {
      const p = getProfile(), parts = d.prof.split('.'), v = e.target.type === 'number' ? parseFloat(e.target.value) : e.target.value.trim();
      if (e.target.type === 'number' && (isNaN(v) || v < 0)) { toast('Enter a number'); renderCurrent(); return; }
      if (parts.length === 2) p[parts[0]][parts[1]] = v; else p[parts[0]] = v || 'Weaver (demo)';
      wv.profOpen = true; saveProfile(p); wv.price = null; renderCurrent(); toast('Rates saved. Estimates updated.');
    } else if (d.stock != null) {
      const p = getProfile(); p.stock[+d.stock] = e.target.checked; wv.profOpen = true; saveProfile(p); renderCurrent();
    }
  });
  wvEl.addEventListener('toggle', e => { if (e.target.matches && e.target.matches('[data-profd]')) wv.profOpen = e.target.open; }, true);

  /* ================= demo tools ================= */
  if (PRESENT) $('demo').hidden = true;
  $('demoBtn').onclick = () => { $('demoPanel').hidden = !$('demoPanel').hidden; };
  $('dSamples').onclick = () => {
    const keep = getOrders().filter(o => !o.sample); W.sampleTickets(today()).forEach(s => keep.push(s)); saveOrders(keep);
    wv.selected = null; wv.workFor = null; wv.filter = 'open'; $('demoPanel').hidden = true; toast('3 sample requests loaded into the weaver queue'); renderCurrent();
  };
  $('dFill').onclick = () => {
    $('name').value = 'Sofia'; $('origin').value = 'Spain'; $('date').value = W.addDays(today(), 75);
    state.stops = ['gate', 'parade', 'beauty', 'souq', 'palms']; state.camels = 3; state.trail = [];
    state.interests = ['falcon', 'sea']; state.homeSymbol = 'heart'; state.c1 = 1; state.c2 = 3; state.product = 'wall'; state.path = 'before';
    $('request').value = 'Could you add a small olive branch? It is the tree on my family\'s farm.'; $('email').value = 'sofia@example.com'; $('ordernote').value = '';
    delete $('window').dataset.example; $('demoPanel').hidden = true; go('visitor'); refresh(); toast('Sample visitor filled in');
  };
  let resetArmed = null;
  $('dReset').onclick = () => {
    if (!resetArmed) { $('dReset').textContent = 'Click again to confirm'; resetArmed = setTimeout(() => { resetArmed = null; $('dReset').textContent = 'Reset everything'; }, 3000); return; }
    clearTimeout(resetArmed); resetArmed = null; $('dReset').textContent = 'Reset everything';
    Object.values(KEYS).forEach(k => store.del(k));
    wv.selected = null; wv.workFor = null; wv.filter = 'open'; wv.profOpen = false; focusOrder = null;
    state.stops = ['gate', 'parade', 'souq', 'palms']; state.camels = 3; state.trail = []; state.interests = []; state.homeSymbol = null; state.c1 = 0; state.c2 = 1; state.product = 'wall'; state.path = 'festival';
    $('name').value = 'Aisha'; $('origin').value = ''; $('date').value = today(); $('request').value = ''; $('email').value = ''; $('ordernote').value = ''; orderMsg('');
    $('demoPanel').hidden = true; toast('Everything reset'); go('visitor'); refresh();
  };

  /* ================= start ================= */
  buildOptions();
  state.stops = ['gate', 'parade', 'souq', 'palms']; state.camels = 3;
  route();
  window.addEventListener('resize', drawStrips);
  window.WJ = { state, getOrders, getProfile, go };   // handy for automated checks
})();
