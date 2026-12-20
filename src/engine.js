// Runway engine: pure functions, no DOM. Time is measured in weeks since project start.
export const WEEKS_PER_MONTH = 52 / 12;
export const HORIZON_WEEKS = 520;
const DAY = 86400000;

export function parseDate(s) {
  const [y, m, d] = s.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}
export function fmtDate(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}
export function weekToDate(startMs, week) {
  return startMs + week * 7 * DAY;
}

// Hours of real work available in each week, from the planner's settings.
// params: { start:'YYYY-MM-DD', hoursPerWeek, decayPerMonth, floor, blackouts:[{from,to,hoursPerWeek}] }
export function capacityByWeek(params, weeks = HORIZON_WEEKS) {
  const start = parseDate(params.start);
  const out = new Float64Array(weeks);
  const bl = (params.blackouts || []).map(b => ({
    from: parseDate(b.from), to: parseDate(b.to), h: Number(b.hoursPerWeek) || 0,
  }));
  for (let w = 0; w < weeks; w++) {
    let hours = 0;
    for (let d = 0; d < 7; d++) {
      const t = start + (w * 7 + d) * DAY;
      let rate = params.hoursPerWeek;
      for (const b of bl) if (t >= b.from && t <= b.to) rate = Math.min(rate, b.h);
      hours += rate / 7;
    }
    const months = w / WEEKS_PER_MONTH;
    const productivity = Math.max(params.floor, 1 - params.decayPerMonth * months);
    out[w] = hours * productivity;
  }
  return out;
}

// Cumulative-hours curve with conversions in both directions.
export function makeClock(params, weeks = HORIZON_WEEKS) {
  const cap = capacityByWeek(params, weeks);
  const cum = new Float64Array(weeks + 1);
  for (let w = 0; w < weeks; w++) cum[w + 1] = cum[w] + cap[w];
  const hoursAt = (week) => {
    if (week <= 0) return 0;
    if (week >= weeks) return cum[weeks];
    const i = Math.floor(week);
    return cum[i] + cap[i] * (week - i);
  };
  const weekAt = (hours) => {
    if (hours <= 0) return 0;
    if (hours > cum[weeks]) return Infinity;
    let lo = 0, hi = weeks;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] < hours) lo = mid; else hi = mid;
    }
    return lo + (cap[lo] > 0 ? (hours - cum[lo]) / cap[lo] : 0);
  };
  return { hoursAt, weekAt, cap, cum };
}

// Plan-pace hours for a duration the Gantt chart states in months.
export function monthsToHours(months, plannedHoursPerWeek) {
  return months * WEEKS_PER_MONTH * plannedHoursPerWeek;
}

// phases: [{name, likely, done}] where likely is hours of effort. Returns per-phase start/end weeks.
export function schedule(phases, params, clock = makeClock(params)) {
  const asOf = Math.max(0, (parseDate(params.asOf || params.start) - parseDate(params.start)) / (7 * DAY));
  let h = clock.hoursAt(asOf);
  return phases.map(p => {
    const startWeek = clock.weekAt(h);
    h += Math.max(0, p.likely - (p.done || 0));
    return { name: p.name, startWeek, endWeek: clock.weekAt(h) };
  });
}

// What the Gantt chart implies: calendar time equals working time at the planned pace.
export function naiveFinishWeek(phases, params) {
  const asOf = Math.max(0, (parseDate(params.asOf || params.start) - parseDate(params.start)) / (7 * DAY));
  const hours = phases.reduce((s, p) => s + Math.max(0, p.likely - (p.done || 0)), 0);
  return asOf + hours / params.plannedHoursPerWeek;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function triangular(a, m, b, u) {
  if (b <= a) return a;
  const f = (m - a) / (b - a);
  return u < f ? a + Math.sqrt(u * (b - a) * (m - a)) : b - Math.sqrt((1 - u) * (b - a) * (b - m));
}

// phases: [{min, likely, max, done}] in hours. Returns sorted finish weeks.
export function simulate(phases, params, runs = 5000, seed = 2026, clock = makeClock(params)) {
  const rnd = mulberry32(seed);
  const asOf = Math.max(0, (parseDate(params.asOf || params.start) - parseDate(params.start)) / (7 * DAY));
  const base = clock.hoursAt(asOf);
  const finishes = new Float64Array(runs);
  for (let r = 0; r < runs; r++) {
    let total = 0;
    for (const p of phases) total += Math.max(0, triangular(p.min, p.likely, p.max, rnd()) - (p.done || 0));
    finishes[r] = clock.weekAt(base + total);
  }
  finishes.sort();
  return finishes;
}

export function percentile(sorted, q) {
  return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];
}

export function probabilityBy(sorted, week) {
  let lo = 0, hi = sorted.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (sorted[mid] <= week) lo = mid + 1; else hi = mid; }
  return lo / sorted.length;
}

// Push extra hours into one phase and report how far every later phase moves, in weeks.
export function cascade(phases, params, index, extraHours) {
  const clock = makeClock(params);
  const before = schedule(phases, params, clock);
  const changed = phases.map((p, i) => (i === index ? { ...p, likely: p.likely + extraHours } : p));
  const after = schedule(changed, params, clock);
  return before.map((b, i) => ({ name: b.name, shiftWeeks: after[i].endWeek - b.endWeek }));
}
