import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/engine.js';

const P = { start: '2026-01-05', asOf: '2026-01-05', hoursPerWeek: 10, plannedHoursPerWeek: 10, decayPerMonth: 0, floor: 1, blackouts: [] };

test('flat capacity: 20 hours at 10 h/week finishes at week 2', () => {
  const c = E.makeClock(P);
  assert.ok(Math.abs(c.weekAt(20) - 2) < 1e-9);
  assert.ok(Math.abs(c.hoursAt(2.5) - 25) < 1e-9);
});

test('weekAt and hoursAt are inverse', () => {
  const c = E.makeClock({ ...P, decayPerMonth: 0.02, floor: 0.6 });
  for (const h of [1, 37.5, 200, 800]) assert.ok(Math.abs(c.hoursAt(c.weekAt(h)) - h) < 1e-6);
});

test('a two-week blackout pushes finish out by two weeks', () => {
  const b = { ...P, blackouts: [{ from: '2026-01-12', to: '2026-01-25', hoursPerWeek: 0 }] };
  const a = E.makeClock(P).weekAt(50), c = E.makeClock(b).weekAt(50);
  assert.ok(Math.abs(c - a - 2) < 1e-9);
});

test('fatigue decay lengthens the finish and respects the floor', () => {
  const flat = E.makeClock(P).weekAt(400);
  const tired = E.makeClock({ ...P, decayPerMonth: 0.05, floor: 0.5 });
  assert.ok(tired.weekAt(400) > flat);
  assert.ok(tired.cap[500] <= 10 * 0.5 + 1e-9);
});

test('unreachable hours return Infinity', () => {
  assert.equal(E.makeClock({ ...P, hoursPerWeek: 0 }).weekAt(5), Infinity);
});

test('monthsToHours converts the Gantt unit', () => {
  assert.ok(Math.abs(E.monthsToHours(3, 10) - 130) < 1e-9);
});

test('schedule is sequential and honours done hours', () => {
  const ph = [{ name: 'a', likely: 20, done: 10 }, { name: 'b', likely: 10, done: 0 }];
  const s = E.schedule(ph, P);
  assert.ok(Math.abs(s[0].endWeek - 1) < 1e-9);
  assert.ok(Math.abs(s[1].startWeek - s[0].endWeek) < 1e-9);
  assert.ok(Math.abs(s[1].endWeek - 2) < 1e-9);
});

test('naive finish ignores fatigue; real finish does not', () => {
  const p = { ...P, decayPerMonth: 0.02, floor: 0.7 };
  const ph = [{ name: 'a', likely: 300, done: 0 }];
  assert.ok(E.schedule(ph, p)[0].endWeek > E.naiveFinishWeek(ph, p));
});

test('simulation is seeded, sorted, and ordered by percentile', () => {
  const ph = [{ min: 80, likely: 100, max: 200, done: 0 }, { min: 40, likely: 50, max: 120, done: 0 }];
  const a = E.simulate(ph, P, 2000, 7), b = E.simulate(ph, P, 2000, 7);
  assert.deepEqual(Array.from(a), Array.from(b));
  assert.ok(E.percentile(a, 0.5) <= E.percentile(a, 0.8));
  assert.ok(E.percentile(a, 0.8) <= E.percentile(a, 0.95));
  assert.ok(a[0] >= 120 / 10 - 1e-9 && a[a.length - 1] <= 320 / 10 + 1e-9);
});

test('likely-case finish sits inside the simulated range, and skew pushes P50 past it', () => {
  const ph = [{ min: 90, likely: 100, max: 220, done: 0 }];
  const s = E.simulate(ph, P, 4000, 3);
  assert.ok(E.percentile(s, 0.5) > 10);
});

test('probabilityBy is monotone and bounded', () => {
  const s = E.simulate([{ min: 80, likely: 100, max: 200, done: 0 }], P, 1000, 1);
  assert.equal(E.probabilityBy(s, -1), 0);
  assert.equal(E.probabilityBy(s, 1e9), 1);
  assert.ok(E.probabilityBy(s, 12) <= E.probabilityBy(s, 15));
});

test('cascade: extra hours in phase 1 shift every later phase equally', () => {
  const ph = [{ name: 'a', likely: 20 }, { name: 'b', likely: 20 }, { name: 'c', likely: 20 }];
  const r = E.cascade(ph, P, 0, 10);
  r.forEach(x => assert.ok(Math.abs(x.shiftWeeks - 1) < 1e-9));
  const r2 = E.cascade(ph, P, 1, 10);
  assert.ok(Math.abs(r2[0].shiftWeeks) < 1e-9);
  assert.ok(Math.abs(r2[2].shiftWeeks - 1) < 1e-9);
});

test('triangular stays inside bounds', () => {
  for (let u = 0; u <= 1; u += 0.01) { const x = E.triangular(1, 2, 5, u); assert.ok(x >= 1 && x <= 5); }
});
