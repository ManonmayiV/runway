import * as E from './engine.js';
import { DISSERTATION, LAUNCH } from './templates.js';

const TEMPLATES = { dissertation: DISSERTATION, launch: LAUNCH };
const KEY = 'runway.v1';
const $ = (s) => document.querySelector(s);

function fromTemplate(t) {
  return {
    settings: structuredClone(t.settings),
    phases: t.phases.map(([name, months, minF, maxF]) => ({ name, months, minF, maxF, donePct: 0 })),
  };
}
let state;
try { state = JSON.parse(localStorage.getItem(KEY)); } catch { state = null; }
if (!state || !Array.isArray(state.phases) || !state.settings) state = fromTemplate(DISSERTATION);

const SETTINGS = [
  ['start', 'Project start', 'date'],
  ['asOf', 'Plan from (today)', 'date'],
  ['plannedHoursPerWeek', 'Hours per week your Gantt assumed', 'number', 1],
  ['hoursPerWeek', 'Hours per week you really have', 'number', 1],
  ['decayPerMonth', 'Energy lost per month (0.01 = 1%)', 'number', 0.005],
  ['floor', 'Lowest energy level (0.7 = 70%)', 'number', 0.05],
  ['deadline', 'Your deadline', 'date'],
];

function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {} }
const num = (v, d = 0) => (Number.isFinite(+v) ? +v : d);

function toEngine() {
  const s = state.settings;
  const params = { ...s, plannedHoursPerWeek: Math.max(1, num(s.plannedHoursPerWeek, 10)),
    hoursPerWeek: Math.max(0, num(s.hoursPerWeek)), decayPerMonth: Math.max(0, num(s.decayPerMonth)),
    floor: Math.min(1, Math.max(0.05, num(s.floor, 1))) };
  const phases = state.phases.map(p => {
    const likely = E.monthsToHours(Math.max(0, num(p.months)), params.plannedHoursPerWeek);
    return { name: p.name, likely, min: likely * Math.min(1, num(p.minF, 1)), max: likely * Math.max(1, num(p.maxF, 1)),
      done: likely * Math.min(100, Math.max(0, num(p.donePct))) / 100 };
  });
  return { params, phases };
}

const start = () => E.parseDate(state.settings.start);
const dateOf = (w) => (Number.isFinite(w) ? E.fmtDate(E.weekToDate(start(), w)) : 'never (past 10 years)');
const weeksStr = (w) => (Math.abs(w) < 1.5 ? `${Math.round(w * 7)} days` : `${w.toFixed(1)} weeks`);

function render() {
  const { params, phases } = toEngine();
  const clock = E.makeClock(params);
  const sched = E.schedule(phases, params, clock);
  const sim = E.simulate(phases, params, 5000, 2026, clock);
  const p50 = E.percentile(sim, .5), p80 = E.percentile(sim, .8), p95 = E.percentile(sim, .95);
  const naive = E.naiveFinishWeek(phases, params);
  const deadlineW = (E.parseDate(params.deadline) - start()) / (7 * 86400000);
  const prob = E.probabilityBy(sim, deadlineW);
  const cls = prob >= .8 ? 'ok' : prob >= .4 ? 'warn' : 'bad';

  $('#verdict').innerHTML = `
    <div class="stat ${cls}"><b>${Math.round(prob * 100)}%</b><span>chance of finishing by ${params.deadline}</span></div>
    <div class="stat"><b>${dateOf(naive)}</b><span>finish if calendar time were working time (the Gantt view)</span></div>
    <div class="stat"><b>${dateOf(p50)}</b><span>median finish (P50), ${Number.isFinite(p50) ? weeksStr(p50 - naive) + ' after the Gantt view' : ''}</span></div>
    <div class="stat"><b>${dateOf(p80)}</b><span>P80: plan to this date if you want to be wrong one time in five</span></div>
    <div class="stat"><b>${dateOf(p95)}</b><span>P95 finish</span></div>`;

  drawGantt(sched, phases, params, { p50, p80, p95, deadlineW });
  drawHist(sim, { p50, p80, p95, deadlineW });
  renderCascade(phases, params);
}

function drawGantt(sched, phases, params, m) {
  const rowH = 24, left = 300, W = 1000, top = 26;
  const asOf = (E.parseDate(params.asOf) - start()) / (7 * 86400000);
  const finite = [...sched.map(s => s.endWeek), m.p95, m.deadlineW].filter(Number.isFinite);
  const maxW = Math.max(...finite, 10) * 1.03;
  const x = (w) => left + (Math.min(w, maxW) / maxW) * (W - left - 10);
  const H = top + sched.length * rowH + 30;
  let g = '';
  const years = new Set();
  for (let w = 0; w <= maxW; w += 1) {
    const d = new Date(E.weekToDate(start(), w));
    const key = d.getUTCFullYear() * 12 + d.getUTCMonth();
    if (!years.has(key) && d.getUTCDate() <= 7) {
      years.add(key);
      g += `<line x1="${x(w)}" x2="${x(w)}" y1="${top - 6}" y2="${H - 24}" stroke="#27405f" stroke-width="0.5"/>`;
      if (d.getUTCMonth() % 6 === 0) g += `<text class="dim" x="${x(w) + 2}" y="${top - 10}">${d.toLocaleString('en', { month: 'short', timeZone: 'UTC' })} ${d.getUTCFullYear()}</text>`;
    }
  }
  let naiveCursor = asOf;
  sched.forEach((s, i) => {
    const y = top + i * rowH;
    const hrs = Math.max(0, phases[i].likely - phases[i].done);
    naiveCursor += hrs / params.plannedHoursPerWeek;
    const x1 = x(s.startWeek), x2 = Number.isFinite(s.endWeek) ? x(s.endWeek) : x(maxW);
    g += `<text x="${left - 8}" y="${y + 15}" text-anchor="end">${esc(trim(s.name, 46))}</text>`;
    g += `<rect x="${x1}" y="${y + 3}" width="${Math.max(2, x2 - x1)}" height="${rowH - 8}" rx="3" fill="#8fd3f4" opacity="${hrs === 0 ? .25 : .9}"><title>${esc(s.name)}: ${dateOf(s.startWeek)} to ${dateOf(s.endWeek)}</title></rect>`;
    g += `<line x1="${x(naiveCursor)}" x2="${x(naiveCursor)}" y1="${y + 1}" y2="${y + rowH - 3}" stroke="#ffb86b" stroke-width="2"><title>Gantt view ends this phase ${dateOf(naiveCursor)}</title></line>`;
  });
  const v = (w, color, label, dash) => Number.isFinite(w) ? `<line x1="${x(w)}" x2="${x(w)}" y1="${top - 4}" y2="${H - 24}" stroke="${color}" stroke-width="1.5" ${dash ? 'stroke-dasharray="4 3"' : ''}/><text x="${x(w)}" y="${H - 10}" text-anchor="middle" fill="${color}" style="fill:${color}">${label}</text>` : '';
  g += v(m.p50, '#cfeeff', 'P50') + v(m.p80, '#7fe0b0', 'P80') + v(m.p95, '#ff7a7a', 'P95') + v(m.deadlineW, '#ffb86b', 'deadline', true);
  $('#gantt').innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" role="img" aria-label="Likely-case schedule by phase with percentile finish lines">${g}</svg>`;
}

function drawHist(sim, m) {
  const W = 1000, H = 150, left = 20, bins = 40;
  const fin = Array.from(sim).filter(Number.isFinite);
  if (!fin.length) { $('#hist').innerHTML = ''; return; }
  const lo = fin[0], hi = fin[fin.length - 1] || lo + 1, span = Math.max(1e-6, hi - lo);
  const counts = new Array(bins).fill(0);
  fin.forEach(f => { counts[Math.min(bins - 1, Math.floor(((f - lo) / span) * bins))]++; });
  const mx = Math.max(...counts), bw = (W - left * 2) / bins;
  const x = (w) => left + ((w - lo) / span) * (W - left * 2);
  let g = counts.map((c, i) => {
    const h = (c / mx) * (H - 50), bx = left + i * bw, w0 = lo + (i / bins) * span;
    return `<rect x="${bx + 1}" y="${H - 28 - h}" width="${bw - 2}" height="${h}" fill="${w0 <= m.deadlineW ? '#7fe0b0' : '#4b6f94'}"/>`;
  }).join('');
  g += `<text class="dim" x="${left}" y="${H - 8}">${dateOf(lo)}</text><text class="dim" x="${W - left}" y="${H - 8}" text-anchor="end">${dateOf(hi)}</text>`;
  g += `<text class="dim" x="${W / 2}" y="14" text-anchor="middle">Finish date across 5,000 simulated runs. Green bars finish by your deadline.</text>`;
  if (m.deadlineW >= lo && m.deadlineW <= hi) g += `<line x1="${x(m.deadlineW)}" x2="${x(m.deadlineW)}" y1="20" y2="${H - 28}" stroke="#ffb86b" stroke-dasharray="4 3"/>`;
  $('#hist').innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" role="img" aria-label="Histogram of simulated finish dates">${g}</svg>`;
}

function renderCascade(phases, params) {
  const sel = $('#slipPhase');
  const keep = sel.value;
  sel.innerHTML = state.phases.map((p, i) => `<option value="${i}">${i + 1}. ${esc(trim(p.name, 50))}</option>`).join('');
  if (keep && keep < state.phases.length) sel.value = keep;
  const idx = num(sel.value);
  const extra = Math.max(0, num($('#slipWeeks').value)) * params.plannedHoursPerWeek;
  const rows = E.cascade(phases, params, idx, extra);
  $('#cascade tbody').innerHTML = rows.map((r, i) => `<tr><td>${i + 1}. ${esc(r.name)}</td><td>${i < idx ? '<span class="dim">unaffected</span>' : Number.isFinite(r.shiftWeeks) ? weeksStr(r.shiftWeeks) : 'never'}</td></tr>`).join('');
}

function renderControls() {
  $('#settings').innerHTML = SETTINGS.map(([k, label, type, step]) =>
    `<label>${label}<input data-k="${k}" type="${type}" ${step ? `step="${step}" min="0"` : ''} value="${state.settings[k] ?? ''}"></label>`).join('');
  $('#blackouts').innerHTML = state.settings.blackouts.map((b, i) => `
    <div class="bl"><label>From<input type="date" data-b="${i}" data-f="from" value="${b.from}"></label>
    <label>To<input type="date" data-b="${i}" data-f="to" value="${b.to}"></label>
    <label>Hours/week then<input type="number" min="0" step="1" data-b="${i}" data-f="hoursPerWeek" value="${b.hoursPerWeek}"></label>
    <button type="button" data-rm="${i}" aria-label="Remove range ${i + 1}">Remove</button></div>`).join('');
  $('#phases tbody').innerHTML = state.phases.map((p, i) => `<tr>
    <td>${i + 1}</td>
    <td><input type="text" data-p="${i}" data-f="name" value="${esc(p.name)}" aria-label="Phase name"></td>
    <td><input type="number" min="0" step="0.5" data-p="${i}" data-f="months" value="${p.months}" aria-label="Months"></td>
    <td><input type="number" min="0.1" max="1" step="0.05" data-p="${i}" data-f="minF" value="${p.minF}" aria-label="Low multiplier"></td>
    <td><input type="number" min="1" step="0.1" data-p="${i}" data-f="maxF" value="${p.maxF}" aria-label="High multiplier"></td>
    <td><input type="number" min="0" max="100" step="5" data-p="${i}" data-f="donePct" value="${p.donePct}" aria-label="Percent done"></td>
    <td><button type="button" data-up="${i}" aria-label="Move up">↑</button> <button type="button" data-dn="${i}" aria-label="Move down">↓</button> <button type="button" data-del="${i}" aria-label="Delete phase">✕</button></td></tr>`).join('');
}

function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function trim(s, n) { return s.length > n ? s.slice(0, n - 1) + '…' : s; }

document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.dataset.k) state.settings[t.dataset.k] = t.type === 'number' ? num(t.value) : t.value;
  else if (t.dataset.p !== undefined) state.phases[+t.dataset.p][t.dataset.f] = t.type === 'number' ? num(t.value) : t.value;
  else if (t.dataset.b !== undefined) state.settings.blackouts[+t.dataset.b][t.dataset.f] = t.type === 'number' ? num(t.value) : t.value;
  else if (t.id !== 'slipWeeks' && t.id !== 'slipPhase') return;
  save(); render();
});
document.addEventListener('click', (e) => {
  const t = e.target.closest('button'); if (!t) return;
  const d = t.dataset;
  if (d.del !== undefined) state.phases.splice(+d.del, 1);
  else if (d.up !== undefined && +d.up > 0) { const i = +d.up; [state.phases[i - 1], state.phases[i]] = [state.phases[i], state.phases[i - 1]]; }
  else if (d.dn !== undefined && +d.dn < state.phases.length - 1) { const i = +d.dn; [state.phases[i + 1], state.phases[i]] = [state.phases[i], state.phases[i + 1]]; }
  else if (d.rm !== undefined) state.settings.blackouts.splice(+d.rm, 1);
  else if (t.id === 'addBlackout') { const s = state.settings.start; state.settings.blackouts.push({ from: s, to: s, hoursPerWeek: 0 }); }
  else if (t.id === 'addPhase') state.phases.push({ name: 'New phase', months: 1, minF: 0.9, maxF: 1.8, donePct: 0 });
  else if (t.id === 'export') {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }));
    a.download = 'runway-plan.json'; a.click(); URL.revokeObjectURL(a.href); return;
  } else return;
  save(); renderControls(); render();
});
$('#import').addEventListener('change', async (e) => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const j = JSON.parse(await f.text());
    if (!j.settings || !Array.isArray(j.phases) || !Array.isArray(j.settings.blackouts || [])) throw new Error('shape');
    j.settings.blackouts ||= [];
    state = j; save(); renderControls(); render();
  } catch { alert('That file is not a Runway plan.'); }
});
$('#template').innerHTML = '<option value="">Keep current</option>' + Object.entries(TEMPLATES).map(([k, t]) => `<option value="${k}">${t.label}</option>`).join('');
$('#template').addEventListener('change', (e) => {
  if (!e.target.value) return;
  state = fromTemplate(TEMPLATES[e.target.value]); e.target.value = ''; save(); renderControls(); render();
});

renderControls(); render();
