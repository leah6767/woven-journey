// Run: node test.js
const assert = require('assert');
const S = require('./sadu.js');

let passed = 0;
function t(name, fn) { fn(); passed++; console.log('ok  -', name); }

const base = { name: 'Aisha', date: '2026-12-14', stops: ['gate', 'parade', 'souq', 'palms'], camels: 4 };

t('same journey gives the same pattern', () => {
  assert.strictEqual(S.patternHash(S.generate(base)), S.patternHash(S.generate({ ...base })));
});
t('different journeys give different patterns', () => {
  const h = new Set([
    base,
    { ...base, name: 'Omar' },
    { ...base, camels: 5 },
    { ...base, stops: ['gate', 'souq', 'parade', 'palms'] },
    { ...base, stops: ['gate', 'parade', 'souq'] },
  ].map(j => S.patternHash(S.generate(j))));
  assert.strictEqual(h.size, 5);
});
t('every row is exactly W cells and uses only palette indices 0-4', () => {
  const p = S.generate(base);
  p.grid.forEach(r => { assert.strictEqual(r.length, S.W); r.forEach(v => assert.ok(v >= 0 && v <= 4)); });
  assert.strictEqual(p.H, p.grid.length);
});
t('border and stop bands are left-right symmetric', () => {
  const p = S.generate({ ...base, stops: S.STATIONS.map(s => s.id) });
  p.bands.filter(b => b.kind === 'stop' || b.kind === 'border').forEach(b => {
    for (let y = b.start; y <= b.end; y++)
      for (let x = 0; x < S.W; x++) assert.strictEqual(p.grid[y][x], p.grid[y][S.W - 1 - x], `row ${y} col ${x}`);
  });
});
t('every motif tile has equal row lengths equal to its period', () => {
  Object.entries(S.MOTIFS).forEach(([k, m]) => m.tile.forEach(r => assert.strictEqual(r.length, m.p, k)));
  S.CAMEL.forEach(r => assert.strictEqual(r.length, 13));
});
t('one camel motif per camel seen, capped at 9 woven', () => {
  const count = j => S.generate(j).bands.filter(b => b.kind === 'camel').reduce((a, b) => a + b.count, 0);
  assert.strictEqual(count({ ...base, camels: 0 }), 0);
  assert.strictEqual(count({ ...base, camels: 4 }), 4);
  assert.strictEqual(count({ ...base, camels: 25 }), 9);
  assert.strictEqual(S.generate({ ...base, camels: 25 }).camels, 25);
});
t('stops are woven in visit order and unknown ids are ignored', () => {
  const p = S.generate({ ...base, stops: ['souq', 'nope', 'gate'] });
  assert.deepStrictEqual(p.bands.filter(b => b.kind === 'stop').map(b => b.id), ['souq', 'gate']);
});
t('empty name falls back to Guest and still weaves', () => {
  const p = S.generate({ name: '  ', date: '2026-12-14', stops: [], camels: 0 });
  assert.ok(p.H > 0);
  assert.ok(p.bands.some(b => b.kind === 'signature' && /Guest/.test(b.meaning)));
});
t('season picks the palette', () => {
  assert.strictEqual(S.seasonOf('2026-12-14'), 'winter');
  assert.strictEqual(S.seasonOf('2026-04-01'), 'spring');
  assert.strictEqual(S.seasonOf('2026-07-01'), 'summer');
  assert.strictEqual(S.seasonOf('2026-10-01'), 'autumn');
});
t('simulated GPS trail visits every station on the route, in order', () => {
  const route = ['gate', 'parade', 'beauty', 'majlis', 'souq'];
  const trail = S.simulateTrail(route, 12);
  assert.ok(trail.length > 50);
  assert.deepStrictEqual(S.detectVisits(trail, 40), route);
});
t('random route starts at the gate and has 5-7 distinct stations', () => {
  for (let i = 0; i < 50; i++) {
    const r = S.randomRoute();
    assert.strictEqual(r[0], 'gate');
    assert.ok(r.length >= 5 && r.length <= 7);
    assert.strictEqual(new Set(r).size, r.length);
  }
});
t('station coordinates sit near Madinat Zayed (within 1 km)', () => {
  S.STATIONS.forEach(s => assert.ok(S.haversine(s.lat, s.lon, S.ORIGIN.lat, S.ORIGIN.lon) < 1000, s.id));
});
t('chart CSV has one line per row', () => {
  const p = S.generate(base);
  assert.strictEqual(S.toChartCSV(p).trim().split('\n').length, p.H);
});

t('interests: max 3, unique, only valid keys, each becomes a band', () => {
  const p = S.generate({ ...base, interests: ['falcon', 'falcon', 'dallah', 'nope', 'heart', 'book'] });
  assert.deepStrictEqual(p.bands.filter(b => b.kind === 'interest').map(b => b.id), ['falcon', 'dallah', 'heart']);
});
t('every interest motif tile is rectangular and matches its period', () => {
  assert.strictEqual(S.INTEREST_KEYS.length, 8);
  S.INTEREST_KEYS.forEach(k => S.MOTIFS[k].tile.forEach(r => assert.strictEqual(r.length, S.MOTIFS[k].p, k)));
});
t('home band uses the visitor colours (5 and 6) and the palette carries them', () => {
  const p = S.generate({ ...base, origin: 'Japan', home: { symbol: 'mountain', c1: 2, c2: 5 } });
  const b = p.bands.find(b => b.kind === 'home');
  assert.ok(b && /Japan/.test(b.meaning));
  const used = new Set(); for (let y = b.start; y <= b.end; y++) p.grid[y].forEach(v => used.add(v));
  assert.ok(used.has(5) && used.has(6));
  assert.strictEqual(p.palette[5], S.GUEST_COLOURS[2].hex);
  assert.strictEqual(p.palette[6], S.GUEST_COLOURS[5].hex);
  assert.strictEqual(p.palette.length, 7);
});
t('no home band without a symbol; bad colours are clamped', () => {
  assert.ok(!S.generate({ ...base, origin: 'Japan' }).bands.some(b => b.kind === 'home'));
  const p = S.generate({ ...base, home: { symbol: 'heart', c1: 99, c2: -4 } });
  assert.ok(p.palette[5] && p.palette[6]);
});
t('origin, interests and home colours change the pattern', () => {
  const h = new Set([base, { ...base, origin: 'Kenya' }, { ...base, interests: ['falcon'] },
    { ...base, home: { symbol: 'heart', c1: 0, c2: 1 } }, { ...base, home: { symbol: 'heart', c1: 0, c2: 2 } }]
    .map(j => S.patternHash(S.generate(j))));
  assert.strictEqual(h.size, 5);
});
t('free-text request does not change the pattern (a weaver reviews it)', () => {
  assert.strictEqual(S.patternHash(S.generate({ ...base, request: 'my cat' })), S.patternHash(S.generate(base)));
});
t('table runner is the wall design turned a quarter turn', () => {
  const p = S.generate(base), w = S.layout(p, 'wall'), r = S.layout(p, 'runner');
  assert.strictEqual(w.H, p.H);
  assert.strictEqual(r.W, p.H); assert.strictEqual(r.H, p.W);
  assert.ok(r.W > r.H);
  for (let y = 0; y < r.H; y++) for (let x = 0; x < r.W; x++) assert.strictEqual(r.grid[y][x], p.grid[p.H - 1 - x][y]);
});
t('order cutoff = visit date minus lead time minus buffer (placeholders)', () => {
  const w = S.orderWindow({ path: 'before', product: 'wall', visitDate: '2027-03-01', today: '2026-12-14' });
  assert.strictEqual(w.cutoff, '2027-01-08'); assert.ok(w.ok);
  const late = S.orderWindow({ path: 'before', product: 'wall', visitDate: '2026-12-20', today: '2026-12-14' });
  assert.ok(!late.ok && late.daysLeft < 0);
  const r = S.orderWindow({ path: 'before', product: 'runner', visitDate: '2027-03-01', today: '2026-12-14' });
  assert.ok(r.cutoff > w.cutoff);                 // shorter lead time, later cutoff
  assert.ok(S.orderWindow({ path: 'festival', product: 'wall', visitDate: '', today: '2026-12-14' }).ok);
  assert.ok(S.orderWindow({ path: 'before', product: 'wall', visitDate: '', today: '2026-12-14' }).missingDate);
});
t('clothing is listed as coming later, not as a product', () => {
  assert.ok(!S.PRODUCTS.clothing); assert.deepStrictEqual(S.COMING_LATER, ['Clothing']);
});

t('runner camels come out upright and facing along the table after the quarter turn', () => {
  const j = { ...base, camels: 1, product: 'runner' };
  const lay = S.layout(S.generate(j), 'runner');
  const mask = S.CAMEL.map(r => r.split('').map(c => c === '#'));
  let found = false;
  for (let y0 = 0; y0 <= lay.H - 9 && !found; y0++) for (let x0 = 0; x0 <= lay.W - 13 && !found; x0++) {
    let ok = true, col = null;
    for (let y = 0; y < 9 && ok; y++) for (let x = 0; x < 13 && ok; x++) {
      const v = lay.grid[y0 + y][x0 + x];
      if (mask[y][x]) { if (v !== 2 && v !== 3) ok = false; else if (col === null) col = v; else if (v !== col) ok = false; }
      else if (v === col && col !== null) ok = false;
    }
    if (ok) found = true;
  }
  assert.ok(found, 'upright camel not found in runner layout');
  // and the wall version still has horizontal camel bands
  assert.ok(S.generate({ ...base, camels: 1 }).bands.some(b => b.kind === 'camel' && b.end - b.start + 1 === 9));
});
console.log(`\n${passed} tests passed`);
