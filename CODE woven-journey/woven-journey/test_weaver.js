// Run: node test_weaver.js   (weaver side: estimate, checks, verification, order flow)
const assert = require('assert');
const W = require('./weaver.js');
let passed = 0;
function t(name, fn) { fn(); passed++; console.log('ok  -', name); }
const today = '2026-12-19';
const journey = { name: 'Redet', origin: 'Ethiopia', date: today, stops: ['gate', 'souq', 'heritage', 'majlis', 'beauty', 'dunes'], camels: 1, interests: ['falcon', 'night'], home: { symbol: 'heart', c1: 0, c2: 2 } };
const prof = W.defaultProfile();
const m = W.metricsFor(journey, 'runner', prof.rates);

t('estimate lines add up to the total, and the deposit is part of it', () => {
  const e = W.estimate(m, prof.rates);
  const sum = e.lines.reduce((a, l) => a + l.amount, 0);
  assert.strictEqual(sum, e.total); assert.ok(e.total > 0); assert.ok(e.deposit <= e.total);
});
t('a higher hourly rate gives a higher price', () => {
  const a = W.estimate(m, prof.rates).total;
  const b = W.estimate(m, Object.assign({}, prof.rates, { hourly: prof.rates.hourly * 2 })).total;
  assert.ok(b > a);
});
t('checks cover timing, capacity, materials, size and the request', () => {
  const ev = W.evaluate({ journey, product: 'runner', path: 'festival', visitDate: today }, prof, { load: W.activeLoad([]), today });
  const ids = ev.checks.map(c => c.id);
  ['timing', 'capacity', 'materials', 'size', 'request'].forEach(id => assert.ok(ids.includes(id), id));
});
t('a fresh order passes the independent verification', () => {
  const tk = W.newTicket({ journey, product: 'runner', path: 'festival', contact: 'x@example.com', idSuffix: 'T1', now: today + 'T09:00:00Z' });
  W.verifyTicket(tk).forEach(r => assert.ok(r.ok, r.id));
});
t('a changed design is caught by the verification', () => {
  const tk = W.newTicket({ journey, product: 'runner', path: 'festival', contact: 'x@example.com', idSuffix: 'T2', now: today + 'T09:00:00Z' });
  tk.journey.camels = 5;
  assert.ok(!W.verifyTicket(tk).find(r => r.id === 'hash').ok);
});
t('only the right person can move an order on', () => {
  assert.ok(W.canTransition('submitted', 'quoted', 'weaver'));
  assert.ok(!W.canTransition('submitted', 'quoted', 'visitor'));
  assert.ok(W.canTransition('quoted', 'approved', 'visitor'));
  assert.ok(!W.canTransition('submitted', 'weaving', 'weaver'));
});
console.log('\n' + passed + ' weaver tests passed');
