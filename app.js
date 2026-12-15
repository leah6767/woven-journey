(function () {
  'use strict';
  const S = window.Sadu;
  const $ = id => document.getElementById(id);
  const CELL = 12;
  const COUNTRIES = ['Afghanistan','Algeria','Argentina','Australia','Austria','Bahrain','Bangladesh','Belgium','Brazil','Canada','Chile','China','Colombia','Denmark','Egypt','Ethiopia','Finland','France','Germany','Ghana','Greece','Hungary','India','Indonesia','Iran','Iraq','Ireland','Italy','Japan','Jordan','Kazakhstan','Kenya','Kuwait','Lebanon','Malaysia','Mexico','Morocco','Nepal','Netherlands','New Zealand','Nigeria','Norway','Oman','Pakistan','Palestine','Philippines','Poland','Portugal','Qatar','Romania','Russia','Saudi Arabia','Singapore','South Africa','South Korea','Spain','Sri Lanka','Sudan','Sweden','Switzerland','Syria','Thailand','Tunisia','Turkey','Ukraine','United Arab Emirates','United Kingdom','United States','Uzbekistan','Vietnam','Yemen'];
  const FESTIVAL_PATHS = {
    before:   { label: 'Order before my visit', note: 'Collect it at the festival. Needs an order cutoff.' },
    festival: { label: 'Order at the festival', note: 'Pay there; it is woven afterwards and shipped to your home.' }
  };

  const state = { stops: [], camels: 0, trail: [], walking: false, interests: [], homeSymbol: null, c1: 0, c2: 1,
                  product: 'wall', path: 'festival' };

  const store = {
    get(k, d) { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  };
  const today = () => new Date().toISOString().slice(0, 10);
  const fmt = iso => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

  /* ---------- woven strips for the masthead and footer ---------- */
  function drawStrip(cv, spec, cell) {
    const w = Math.max(320, (cv.parentElement.clientWidth || window.innerWidth)), pal = S.PALETTES.winter;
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
  const drawStrips = () => { drawStrip($('stripTop'), STRIP, 6); drawStrip($('stripBottom'), STRIP.slice().reverse(), 6); };

  /* ---------- inputs ---------- */
  $('date').value = today();
  $('countries').innerHTML = COUNTRIES.map(c => '<option value="' + c + '">').join('');

  function makeChip(parent, label, onClick) {
    const b = document.createElement('button'); b.className = 'chip'; b.type = 'button'; b.textContent = label;
    b.addEventListener('click', onClick); parent.appendChild(b); return b;
  }
  const chipLabel = (b, text, n) => { b.innerHTML = ''; if (n) { const s = document.createElement('span'); s.className = 'n'; s.textContent = n; b.appendChild(s); } b.appendChild(document.createTextNode(text)); };

  // places
  S.STATIONS.forEach(s => {
    const b = makeChip($('chips'), s.label, () => {
      if (state.walking) return;
      const i = state.stops.indexOf(s.id);
      if (i >= 0) state.stops.splice(i, 1); else state.stops.push(s.id);
      state.trail = []; refresh();
    });
    b.dataset.id = s.id;
  });
  // interests (max 3)
  S.INTEREST_KEYS.forEach(k => {
    const b = makeChip($('interestChips'), S.MOTIFS[k].name, () => {
      const i = state.interests.indexOf(k);
      if (i >= 0) state.interests.splice(i, 1); else if (state.interests.length < 3) state.interests.push(k);
      refresh();
    });
    b.dataset.k = k;
  });
  // home symbol (single choice, tap again to remove)
  S.INTEREST_KEYS.concat(['diamond', 'chevron']).forEach(k => {
    const b = makeChip($('homeChips'), S.MOTIFS[k].name, () => { state.homeSymbol = state.homeSymbol === k ? null : k; refresh(); });
    b.dataset.k = k;
  });
  // colour swatches
  [['sw1', 'c1'], ['sw2', 'c2']].forEach(([id, key]) => S.GUEST_COLOURS.forEach((c, i) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'sw'; b.style.background = c.hex; b.title = c.name; b.setAttribute('aria-label', c.name + ' for ' + key);
    b.addEventListener('click', () => { state[key] = i; refresh(); }); b.dataset.i = i; $(id).appendChild(b);
  }));
  // products and paths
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
    Object.entries(FESTIVAL_PATHS).forEach(([k, p]) => {
      const l = document.createElement('label'); l.className = 'opt'; l.dataset.k = k;
      l.innerHTML = '<input type="radio" name="path"><span><b></b><small></small></span>';
      l.querySelector('b').textContent = p.label; l.querySelector('small').textContent = p.note;
      l.querySelector('input').addEventListener('change', () => { state.path = k; refresh(); });
      paths.appendChild(l);
    });
  }
  $('camPlus').onclick = () => { state.camels = Math.min(99, state.camels + 1); refresh(); };
  $('camMinus').onclick = () => { state.camels = Math.max(0, state.camels - 1); refresh(); };
  $('reset').onclick = () => { if (state.walking) return; state.stops = []; state.camels = 0; state.trail = []; refresh(); };
  ['name', 'origin', 'date', 'request'].forEach(id => $(id).addEventListener('input', refresh));

  /* ---------- simulated walk ---------- */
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

  /* ---------- map ---------- */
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

  /* ---------- rug ---------- */
  let current = null, shown = null;
  function drawRug(p, lay) {
    const cv = $('rug'), fr = 14, w = lay.W * CELL, h = lay.H * CELL, runner = state.product === 'runner';
    cv.width = runner ? w + fr * 2 : w; cv.height = runner ? h : h + fr * 2;
    const ox = runner ? fr : 0, oy = runner ? 0 : fr, g = cv.getContext('2d');
    g.clearRect(0, 0, cv.width, cv.height);
    g.strokeStyle = p.palette[2]; g.lineWidth = 2;
    if (runner) {
      for (let y = 3; y < h; y += 6) { const j = ((y * 7) % 5) - 2;
        g.beginPath(); g.moveTo(fr, y); g.lineTo(0, y + j); g.stroke(); g.beginPath(); g.moveTo(fr + w, y); g.lineTo(fr * 2 + w, y + j); g.stroke(); }
    } else {
      for (let x = 3; x < w; x += 6) { const j = ((x * 7) % 5) - 2;
        g.beginPath(); g.moveTo(x, fr); g.lineTo(x + j, 0); g.stroke(); g.beginPath(); g.moveTo(x, fr + h); g.lineTo(x + j, fr * 2 + h); g.stroke(); }
    }
    for (let y = 0; y < lay.H; y++) for (let x = 0; x < lay.W; x++) {
      g.fillStyle = p.palette[lay.grid[y][x]]; g.fillRect(ox + x * CELL, oy + y * CELL, CELL, CELL);
      g.fillStyle = 'rgba(0,0,0,.14)'; g.fillRect(ox + x * CELL, oy + y * CELL + CELL - 2, CELL, 2);
      g.fillStyle = 'rgba(255,255,255,.06)'; g.fillRect(ox + x * CELL + CELL - 2, oy + y * CELL, 2, CELL);
    }
    cv.style.width = Math.min(cv.width, runner ? 980 : 540) + 'px';
    $('rugwrap').classList.toggle('table', runner);
    $('rugwrap').querySelector('.rod').style.width = runner ? '0' : Math.min(cv.width, 540) + 24 + 'px';
  }

  function motifThumb(p, band) {
    const cv = document.createElement('canvas'), z = 4, mid = Math.floor(p.W / 2), half = band.kind === 'stop' ? 9 : 14;
    const rows = p.grid.slice(band.start, band.end + 1).map(r => r.slice(mid - half, mid + half + 1));
    cv.width = rows[0].length * z; cv.height = rows.length * z;
    const g = cv.getContext('2d');
    rows.forEach((r, y) => r.forEach((v, x) => { g.fillStyle = p.palette[v]; g.fillRect(x * z, y * z, z, z); }));
    return cv;
  }
  function drawCard(p) {
    const el = $('card'); el.innerHTML = '';
    const items = p.bands.filter(b => ['stop', 'camel', 'interest', 'home', 'signature'].includes(b.kind));
    if (items.length === 1) { el.innerHTML = '<p class="note">Pick places, interests or a home symbol and each motif is explained here.</p>'; }
    let camelDone = false;
    items.forEach(b => {
      if (b.kind === 'camel') { if (camelDone) return; camelDone = true; }
      const d = document.createElement('div'); d.className = 'motif';
      d.appendChild(motifThumb(p, b));
      const t = document.createElement('div'); t.innerHTML = '<b></b><span></span>';
      t.firstChild.textContent = b.kind === 'stop' ? b.station + ' · ' + b.name
        : b.kind === 'camel' ? p.camels + ' camel' + (p.camels === 1 ? '' : 's') + ' met' + (p.camels > p.woven ? ' (' + p.woven + ' woven)' : '')
        : b.kind === 'interest' ? 'Your interest · ' + b.name
        : b.kind === 'home' ? 'Home band · ' + b.name : 'Signature';
      t.lastChild.textContent = b.kind === 'camel' ? 'One camel motif for each camel you met.' : b.meaning;
      d.appendChild(t); el.appendChild(d);
    });
  }

  function journey() {
    return { name: $('name').value, origin: $('origin').value, date: $('date').value, stops: state.stops.slice(), camels: state.camels,
      product: state.product, interests: state.interests.slice(), home: state.homeSymbol ? { symbol: state.homeSymbol, c1: state.c1, c2: state.c2 } : null, request: $('request').value.trim() };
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
      el.innerHTML = 'Order at the festival and it is woven afterwards, then shipped to ' + (($('origin').value || 'your home').replace(/</g, '&lt;')) + '. Weaving time, shipping cost and customs are confirmed by the weaver after review. ' + ph;
    } else if (w.missingDate) {
      el.classList.add('warn'); el.textContent = 'Choose your visit date in step 1 so we can work out the order cutoff.';
    } else if (w.ok) {
      el.classList.add('good');
      el.innerHTML = 'Order by <b>' + fmt(w.cutoff) + '</b> (' + w.daysLeft + ' day' + (w.daysLeft === 1 ? '' : 's') + ' left) to collect it at the festival on ' + fmt($('date').value) + '. Based on ' + w.leadDays + ' days weaving + ' + w.bufferDays + ' days buffer. ' + ph + ' The weavers confirm real lead times.';
    } else {
      el.classList.add('warn');
      el.innerHTML = 'The cutoff for collecting at the festival was <b>' + fmt(w.cutoff) + '</b>, so it is too late for this date. Choose a later visit date, or "Order at the festival" and we ship it home. ' + ph;
    }
    $('order').disabled = !(w.ok);
  }

  function refresh() {
    current = S.generate(journey());
    shown = S.layout(current, state.product);
    paintControls(); drawMap(); drawRug(current, shown);
    drawCard(S.generate(Object.assign(journey(), { product: 'wall' })));   // thumbnails always show motifs upright
    $('rugmeta').textContent = S.PRODUCTS[state.product].label + ' · pattern ' + S.patternHash(current).toUpperCase() + ' · ' + shown.W + ' × ' + shown.H + ' cells · ' +
      current.season + ' palette · ' + state.stops.length + ' place' + (state.stops.length === 1 ? '' : 's') + ', ' + state.camels + ' camel' + (state.camels === 1 ? '' : 's');
  }

  /* ---------- downloads ---------- */
  function download(name, blob) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  const slug = () => (($('name').value || 'guest').replace(/[^\w]+/g, '-').toLowerCase()) + '-' + state.product + '-' + S.patternHash(current);
  $('dlpng').onclick = () => $('rug').toBlob(b => download('woven-journey-' + slug() + '.png', b));
  $('dlcsv').onclick = () => download('weaving-chart-' + slug() + '.csv',
    new Blob(['# product: ' + S.PRODUCTS[state.product].label + '\n# colours: ' + current.palette.map((c, i) => i + '=' + c).join(' ') + '\n' + S.toChartCSV(shown)], { type: 'text/csv' }));

  /* ---------- reservation (simulated) ---------- */
  const STEPS = ['Request received', 'Weaver reviews the design', 'You approve the final design', 'Weaving', null, null];
  $('order').onclick = () => {
    const contact = $('email').value.trim(), w = win(), j = journey();
    if (!contact) { $('email').focus(); return; }
    if (!w.ok) return;
    if (!j.stops.length && !j.interests.length && !j.home) { alert('Add a place, an interest or a home symbol first.'); return; }
    const steps = STEPS.slice(0, 4).concat(state.path === 'before' ? ['Ready to collect at the festival'] : ['Packed and shipped to ' + (j.origin || 'your home')]);
    const ticket = { id: 'WJ-' + S.patternHash(current).toUpperCase(), createdAt: new Date().toISOString(), simulated: true,
      product: state.product, path: state.path, deliver: state.path === 'before' ? 'collect at the festival on ' + j.date : 'ship to ' + (j.origin || 'home'),
      orderCutoff: w.cutoff, placeholders: 'lead time, shipping cost and price are not set until weavers confirm',
      journey: j, contact, note: $('ordernote').value.trim(), motifs: current.bands.filter(b => b.kind !== 'border').map(b => b.name),
      status: steps.map((s, i) => ({ step: s, done: i === 0 })) };
    const orders = store.get('wj_orders', []); orders.push(ticket); store.set('wj_orders', orders);
    download('order-ticket-' + ticket.id + '.json', new Blob([JSON.stringify(ticket, null, 2)], { type: 'application/json' }));
    $('orderok').hidden = false; $('orderok').textContent = 'Reserved (simulated). Ticket ' + ticket.id + ' downloaded. No payment taken.';
    const ol = $('status'); ol.hidden = false; ol.innerHTML = '';
    ticket.status.forEach(s => { const li = document.createElement('li'); li.textContent = s.step; if (s.done) li.className = 'done'; ol.appendChild(li); });
  };

  /* ---------- tester feedback ---------- */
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
    const all = store.get('wj_feedback', []); all.push(f); store.set('wj_feedback', all);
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

  buildOptions();
  state.stops = ['gate', 'parade', 'souq', 'palms']; state.camels = 3;
  refresh(); drawStrips();
  window.addEventListener('resize', drawStrips);
})();
