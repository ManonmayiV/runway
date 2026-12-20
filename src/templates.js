// Default template: the phase list and durations come from a doctoral-timeline Gantt chart
// (months at planned pace). The min/max spreads are illustrative assumptions, not measurements:
// replace them with your own.
export const DISSERTATION = {
  label: 'Doctoral dissertation (13 phases)',
  settings: { start: '2026-08-24', asOf: '2026-08-24', plannedHoursPerWeek: 10, hoursPerWeek: 10, decayPerMonth: 0.005, floor: 0.8, deadline: '2029-05-31', blackouts: [
    { from: '2026-12-21', to: '2027-01-03', hoursPerWeek: 0 },
    { from: '2027-07-05', to: '2027-07-18', hoursPerWeek: 0 },
  ] },
  // [name, likely months, min factor, max factor]
  phases: [
    ['Proposal development and committee approval', 2, 0.9, 1.4],
    ['Comprehensive literature review', 3, 0.9, 1.4],
    ['IRB submission and approval', 2, 0.8, 1.8],
    ['Quantitative setup: cloud and benchmark environment', 2, 0.9, 1.5],
    ['Quantitative data collection (experiments)', 3, 0.9, 1.4],
    ['Quantitative data analysis', 2, 0.9, 1.4],
    ['Interview recruitment', 1, 0.8, 2.0],
    ['Interviews (15 to 20)', 3, 0.9, 1.5],
    ['Thematic analysis', 2, 0.9, 1.4],
    ['Mixed-methods integration and framework', 2, 0.9, 1.5],
    ['Writing chapters 1 to 5', 4, 0.9, 1.7],
    ['Committee review and revisions', 2, 0.8, 1.8],
    ['Defense preparation and final defense', 1, 0.9, 1.4],
  ],
};
export const LAUNCH = {
  label: 'Side project to launch (short example)',
  settings: { start: '2026-09-07', asOf: '2026-09-07', plannedHoursPerWeek: 8, hoursPerWeek: 8, decayPerMonth: 0.02, floor: 0.7, deadline: '2027-03-01', blackouts: [] },
  phases: [
    ['Scope and design', 1, 0.8, 1.6],
    ['Build core', 3, 0.9, 2.0],
    ['Testing and fixes', 1.5, 0.9, 2.2],
    ['Write docs and launch page', 1, 0.8, 1.8],
  ],
};
