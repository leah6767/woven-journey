/* Woven Journey: weaver-side logic.
 * Pure, rule-based functions (no DOM, no AI): cost estimate, feasibility checks, design adjustments,
 * independent verification of an order, and the order status flow between visitor and weaver.
 * Every rate below is a PLACEHOLDER. The weaver edits them in the app; nothing here is a real price.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./sadu.js'));
  else root.Weaver = factory(root.Sadu);
})(typeof self !== 'undefined' ? self : this, function (Sadu) {
  'use strict';

  const CURRENCY = 'AED';
  const DAY = 86400000;
  const parseDay = d => Date.parse(d + 'T00:00:00Z');
  const fmtDay = t => new Date(t).toISOString().slice(0, 10);
  const addDays = (iso, n) => fmtDay(parseDay(iso) + n * DAY);
  const diffDays = (a, b) => Math.round((parseDay(a) - parseDay(b)) / DAY);   // a - b

  /* ---------- weaver profile (all placeholders, editable in the app) ---------- */
  function defaultProfile() {
    return {
      name: 'Weaver (demo)',
      rates: { hourly: 25, cellsPerHour: 120, secPerChange: 3, materialPer1000: 8, finishingFee: 60, depositPct: 30, cellCm: 1 },
      capacity: { hoursPerDay: 4, maxActive: 3, loomMaxCm: 120, maxLengthCm: 250 },
      // which of the visitor's home colours she can source (same order as Sadu.GUEST_COLOURS)
      stock: Sadu.GUEST_COLOURS.map(c => ['Green', 'Yellow', 'Orange', 'Brown'].includes(c.name))
    };
  }

  /* ---------- design metrics ---------- */
  function colourChanges(grid) {
    let n = 0;
    for (const row of grid) for (let x = 1; x < row.length; x++) if (row[x] !== row[x - 1]) n++;
    return n;
  }
  function usedColours(grid) {
    const s = new Set();
    for (const row of grid) for (const v of row) s.add(v);
    return s;
  }
  function metricsFor(journey, product, rates) {
    const pattern = Sadu.generate(Object.assign({}, journey, { product }));
    const lay = Sadu.layout(pattern, product);
    const cm = rates.cellCm;
    const a = lay.W * cm, b = lay.H * cm;
    return { pattern, lay, cells: lay.W * lay.H, changes: colourChanges(lay.grid), used: usedColours(lay.grid),
             sizeCm: { w: lay.W * cm, h: lay.H * cm, short: Math.min(a, b), long: Math.max(a, b) } };
  }

  /* ---------- cost estimate ---------- */
  function estimate(m, rates) {
    const weaveHours = m.cells / rates.cellsPerHour;
    const changeHours = (m.changes * rates.secPerChange) / 3600;
    const hours = weaveHours + changeHours;
    const raw = [
      { id: 'labour',    label: 'Weaving labour',        amount: weaveHours * rates.hourly,
        detail: m.cells.toLocaleString('en-US') + ' cells at ' + rates.cellsPerHour + ' cells/hour = ' + weaveHours.toFixed(1) + ' h' },
      { id: 'changes',   label: 'Colour changes',        amount: changeHours * rates.hourly,
        detail: m.changes.toLocaleString('en-US') + ' changes at ' + rates.secPerChange + ' s = ' + changeHours.toFixed(1) + ' h' },
      { id: 'materials', label: 'Wool and materials',    amount: (m.cells / 1000) * rates.materialPer1000,
        detail: (m.cells / 1000).toFixed(1) + ' thousand cells at ' + CURRENCY + ' ' + rates.materialPer1000 },
      { id: 'finishing', label: 'Finishing and fringe',  amount: rates.finishingFee, detail: 'Fixed fee per piece' }
    ];
    const lines = raw.map(l => Object.assign({}, l, { amount: Math.round(l.amount) }));
    const sum = lines.reduce((a, l) => a + l.amount, 0);
    const total = Math.round(sum / 5) * 5;                       // round to the nearest 5
    if (total !== sum) lines.push({ id: 'rounding', label: 'Rounding', amount: total - sum, detail: 'To the nearest 5' });
    return { hours, lines, total, deposit: Math.round(total * rates.depositPct / 100), depositPct: rates.depositPct, currency: CURRENCY };
  }

  /* ---------- schedule and load ---------- */
  function schedule(hours, profile, queueDays, today) {
    const days = Math.max(1, Math.ceil(hours / profile.capacity.hoursPerDay));
    const start = addDays(today, queueDays);
    return { days, queueDays, start, finish: addDays(start, days) };
  }
  // Committed work = approved or weaving orders. Each carries the weaving days from its accepted quote.
  function activeLoad(orders) {
    const act = orders.filter(o => o.status === 'approved' || o.status === 'weaving');
    return { count: act.length, days: act.reduce((a, o) => a + ((o.quote && o.quote.days) || 0), 0) };
  }

  /* ---------- evaluate a design for a weaver ---------- */
  function evaluate(design, profile, ctx) {
    const m = metricsFor(design.journey, design.product, profile.rates);
    const est = estimate(m, profile.rates);
    const sched = schedule(est.hours, profile, ctx.load.days, ctx.today);
    const checks = [];

    // 1. timing
    if (design.path === 'before') {
      if (!design.visitDate) {
        checks.push({ id: 'timing', label: 'Timing', level: 'fail', detail: 'No visit date, so the festival deadline cannot be checked.' });
      } else {
        const latest = addDays(design.visitDate, -Sadu.BUFFER_DAYS);
        const slack = diffDays(latest, sched.finish);
        checks.push(slack >= 0
          ? { id: 'timing', label: 'Timing', level: 'pass', detail: 'Ready about ' + sched.finish + ', ' + slack + ' day' + (slack === 1 ? '' : 's') + ' before the latest date (' + latest + ').' }
          : { id: 'timing', label: 'Timing', level: 'fail', detail: 'Ready about ' + sched.finish + ', ' + (-slack) + ' day' + (slack === -1 ? '' : 's') + ' after the latest date (' + latest + ') for collection at the festival.' });
      }
    } else {
      checks.push({ id: 'timing', label: 'Timing', level: 'pass', detail: 'Ordered at the festival and shipped home. Ready about ' + sched.finish + '; shipping is quoted after finishing.' });
    }
    // 2. capacity
    const cap = profile.capacity.maxActive;
    checks.push(ctx.load.count >= cap
      ? { id: 'capacity', label: 'Capacity', level: 'warn', detail: 'You already have ' + ctx.load.count + ' committed pieces (limit ' + cap + '). Accepting adds to the queue.' }
      : { id: 'capacity', label: 'Capacity', level: 'pass', detail: ctx.load.count + ' of ' + cap + ' places used, about ' + ctx.load.days + ' days of work queued.' });
    // 3. materials (base colours assumed in stock; the visitor's two home colours must be sourced)
    const missing = [];
    [[5, design.journey.home && design.journey.home.c1], [6, design.journey.home && design.journey.home.c2]].forEach(([idx, ci]) => {
      if (m.used.has(idx) && ci != null) {
        const i = Math.min(Sadu.GUEST_COLOURS.length - 1, Math.max(0, ci | 0));
        if (!profile.stock[i] && !missing.includes(Sadu.GUEST_COLOURS[i].name)) missing.push(Sadu.GUEST_COLOURS[i].name);
      }
    });
    checks.push(missing.length
      ? { id: 'materials', label: 'Materials', level: 'fail', detail: 'Not in stock: ' + missing.join(', ') + '.' }
      : { id: 'materials', label: 'Materials', level: 'pass', detail: 'All colours in this design are in stock.' });
    // 4. size
    const s = m.sizeCm, cp = profile.capacity;
    checks.push(s.short > cp.loomMaxCm || s.long > cp.maxLengthCm
      ? { id: 'size', label: 'Size', level: 'fail', detail: Math.round(s.short) + ' x ' + Math.round(s.long) + ' cm is larger than your loom allows (' + cp.loomMaxCm + ' x ' + cp.maxLengthCm + ' cm).' }
      : { id: 'size', label: 'Size', level: 'pass', detail: Math.round(s.short) + ' x ' + Math.round(s.long) + ' cm fits your loom (' + cp.loomMaxCm + ' x ' + cp.maxLengthCm + ' cm).' });
    // 5. the visitor's free-text request always needs a person
    const req = (design.journey.request || '').trim();
    checks.push(req
      ? { id: 'request', label: 'Visitor request', level: 'warn', detail: 'Needs your decision. They wrote: \u201c' + req + '\u201d' }
      : { id: 'request', label: 'Visitor request', level: 'pass', detail: 'No extra request.' });

    return { metrics: m, est, sched, checks, ok: checks.every(c => c.level !== 'fail') };
  }

  /* ---------- design adjustments the weaver can apply (rule-based) ---------- */
  const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const dist = (a, b) => { const x = rgb(a), y = rgb(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };
  const clone = d => JSON.parse(JSON.stringify(d));

  function suggest(design, profile, ctx) {
    const base = evaluate(design, profile, ctx);
    const out = [];
    const mk = (id, label, why, next) => {
      const ev = evaluate(next, profile, ctx);
      return { id, label, why, next, delta: { hours: ev.est.hours - base.est.hours, total: ev.est.total - base.est.total }, evalNext: ev };
    };

    // a) a home colour is out of stock: swap it for the closest colour she has
    const mat = base.checks.find(c => c.id === 'materials');
    if (mat.level === 'fail' && design.journey.home) {
      const h = design.journey.home, G = Sadu.GUEST_COLOURS;
      const inStock = G.map((c, i) => i).filter(i => profile.stock[i]);
      if (inStock.length) {
        const next = clone(design), swaps = [];
        ['c1', 'c2'].forEach(k => {
          const cur = Math.min(G.length - 1, Math.max(0, h[k] | 0));
          if (!profile.stock[cur]) {
            const other = k === 'c1' ? next.journey.home.c2 : next.journey.home.c1;
            const pool = inStock.filter(i => i !== other).length ? inStock.filter(i => i !== other) : inStock;
            const best = pool.reduce((a, b) => dist(G[b].hex, G[cur].hex) < dist(G[a].hex, G[cur].hex) ? b : a);
            swaps.push(G[cur].name + ' for ' + G[best].name);
            next.journey.home[k] = best;
          }
        });
        if (swaps.length) out.push(mk('swap-colour', 'Swap ' + swaps.join(' and '), 'The closest colours you have in stock.', next));
      }
    }

    // b) the date is missed: find the smallest change that makes it
    const tim = base.checks.find(c => c.id === 'timing');
    if (tim.level === 'fail' && design.visitDate) {
      const timingOk = s => !s.evalNext.checks.find(c => c.id === 'timing' && c.level === 'fail');
      const found = [];
      // same design in the other shape
      const other = design.product === 'wall' ? 'runner' : 'wall';
      { const n = clone(design); n.product = other;
        const s = mk('product', 'Make it a ' + Sadu.PRODUCTS[other].label.toLowerCase() + ' instead', 'Same design, different shape and weaving time.', n);
        if (timingOk(s)) found.push(s); }
      // leave bands out one at a time (last interest first, home band last) until the date is met
      const n = clone(design), removed = [];
      const order = (design.journey.interests || []).slice().reverse().map(k => ['i', k]);
      if (design.journey.home) order.push(['h', null]);
      for (const [kind, k] of order) {
        if (kind === 'i') { n.journey.interests = n.journey.interests.filter(x => x !== k); removed.push('the ' + Sadu.MOTIFS[k].name.toLowerCase() + ' band'); }
        else { n.journey.home = null; removed.push('the home band'); }
        const s = mk('drop-' + removed.length, 'Leave out ' + removed.join(' and '), 'Saves weaving time so it is ready for the festival.', clone(n));
        if (timingOk(s)) { found.push(s); break; }
      }
      if (found.length) out.push(...found);
      else out.push({ id: 'no-fix', label: 'No design change fixes the date', why: 'Offer shipping to the visitor\'s home, or a later collection.', next: null, delta: null });
    }
    return out;
  }

  /* ---------- independent verification of an order (a second, separate check) ---------- */
  function verifyTicket(t) {
    const res = [];
    const add = (id, label, ok, detail) => res.push({ id, label, ok, detail });
    const j = Object.assign({}, t.journey, { product: t.product });
    const p = Sadu.generate(j), lay = Sadu.layout(p, t.product);
    add('hash', 'Pattern matches the order', Sadu.patternHash(p) === t.patternHash, 'Rebuilt from the order data and compared with the stored fingerprint.');
    const rowsOk = lay.grid.length === lay.H && lay.grid.every(r => r.length === lay.W && r.every(v => Number.isInteger(v) && v >= 0 && v < p.palette.length));
    add('chart', 'Weaver\'s chart is complete', rowsOk && Sadu.toChartCSV(lay).trim().split('\n').length === lay.H, lay.H + ' rows of ' + lay.W + ' cells, every colour defined.');
    add('request', 'Visitor request kept', !t.requestOriginal || (t.journey.request || '') === t.requestOriginal || !!t.proposalAccepted, 'The visitor\'s own words are stored with the order.');
    add('product', 'Product and delivery valid', !!Sadu.PRODUCTS[t.product] && (t.path === 'before' || t.path === 'festival') && (t.path !== 'before' || !!t.journey.date), 'Product, ordering way and visit date are consistent.');
    if (t.quote) {
      const sum = t.quote.lines.reduce((a, l) => a + l.amount, 0);
      add('quote', 'Quote adds up', sum === t.quote.total && t.quote.deposit <= t.quote.total, 'Lines add up to ' + t.quote.total + ' ' + CURRENCY + '.');
    }
    return res;
  }

  /* ---------- order status flow ---------- */
  const STATUS = {
    submitted:        { label: 'Waiting for the weaver',       waits: 'weaver' },
    quoted:           { label: 'Quote ready: your approval',   waits: 'visitor' },
    changes_proposed: { label: 'Weaver suggests changes',      waits: 'visitor' },
    approved:         { label: 'Approved: deposit paid',       waits: 'weaver' },
    weaving:          { label: 'Being woven',                  waits: 'weaver' },
    ready:            { label: 'Ready',                        waits: null },
    declined:         { label: 'Declined by the weaver',       waits: null },
    cancelled:        { label: 'Cancelled',                    waits: null }
  };
  const FLOW = {
    submitted:        { quoted: 'weaver', changes_proposed: 'weaver', declined: 'weaver', cancelled: 'visitor' },
    quoted:           { approved: 'visitor', cancelled: 'visitor' },
    changes_proposed: { approved: 'visitor', cancelled: 'visitor' },
    approved:         { weaving: 'weaver' },
    weaving:          { ready: 'weaver' },
    ready: {}, declined: {}, cancelled: {}
  };
  function canTransition(from, to, actor) { return !!FLOW[from] && FLOW[from][to] === actor; }
  function transition(t, to, actor, text, now) {
    if (!canTransition(t.status, to, actor)) throw new Error('Not allowed: ' + actor + ' cannot move ' + t.status + ' to ' + to);
    const n = clone(t);
    n.status = to;
    n.history.push({ at: now || new Date().toISOString(), who: actor, status: to, text: text || STATUS[to].label });
    return n;
  }
  function newTicket(o) {
    const j = Object.assign({}, o.journey, { product: o.product });
    const p = Sadu.generate(j);
    const hash = Sadu.patternHash(p);
    const now = o.now || new Date().toISOString();
    return {
      id: 'WJ-' + hash.toUpperCase() + '-' + (o.idSuffix || Math.random().toString(36).slice(2, 6).toUpperCase()),
      createdAt: now, sample: !!o.sample, mine: !!o.mine,
      visitor: { name: (o.journey.name || 'Guest').trim() || 'Guest', origin: (o.journey.origin || '').trim(), contact: o.contact || '' },
      product: o.product, path: o.path, patternHash: hash,
      journey: clone(o.journey), requestOriginal: (o.journey.request || '').trim(),
      note: o.note || '', orderCutoff: o.orderCutoff || null,
      deliver: o.path === 'before' ? 'Collect at the festival on ' + o.journey.date : 'Ship to ' + ((o.journey.origin || '').trim() || 'home'),
      status: 'submitted', quote: null, proposal: null, decline: null, weaverName: null,
      history: [{ at: now, who: 'visitor', status: 'submitted', text: 'Request sent to a weaver' }]
    };
  }

  /* ---------- sample requests for the demo (clearly marked as samples) ---------- */
  function sampleTickets(today) {
    const mk = (name, origin, dayOffset, journeyExtra, product, path, request, idSuffix, ago) => {
      const date = path === 'before' ? addDays(today, dayOffset) : today;
      const j = Object.assign({ name, origin, date, request: request || '' }, journeyExtra);
      const t = newTicket({ journey: j, product, path, contact: 'sample@example.com', sample: true, idSuffix,
        now: new Date(Date.parse(today + 'T09:00:00Z') - ago * 3600000).toISOString() });
      return t;
    };
    return [
      mk('Yuki', 'Japan', 70, { stops: ['gate', 'souq', 'heritage', 'palms'], camels: 2, interests: ['falcon', 'mountain'],
        home: { symbol: 'mountain', c1: 1, c2: 2 } }, 'wall', 'before', 'A small plum blossom if possible. My grandmother loved them.', 'S001', 20),
      mk('Lucas', 'Brazil', 0, { stops: ['gate', 'parade', 'beauty', 'dunes'], camels: 3, interests: ['sport', 'heart'],
        home: { symbol: 'heart', c1: 0, c2: 2 } }, 'runner', 'festival', '', 'S002', 6),
      mk('Amina', 'Kenya', 19, { stops: ['gate', 'parade', 'beauty', 'majlis', 'souq', 'palms'], camels: 4, interests: ['falcon', 'dallah', 'sea'],
        home: { symbol: 'heart', c1: 3, c2: 7 } }, 'wall', 'before', '', 'S003', 2)
    ];
  }

  return { CURRENCY, defaultProfile, colourChanges, usedColours, metricsFor, estimate, schedule, activeLoad, evaluate, suggest,
           verifyTicket, STATUS, FLOW, canTransition, transition, newTicket, sampleTickets, addDays, diffDays };
});
