# Runway

**Calendar time is not working time.** A Gantt chart says a phase takes two months. It does not say you have 10 hours a week for it, that you will be tired in month 18, or that the last week of December is gone. Runway converts the Gantt estimate into hours, lays those hours onto the time you really have, and runs a Monte Carlo simulation to tell you how likely you are to finish by your deadline.

Built for Dev Winter of Creativity. Live demo: https://manonmayiv.github.io/runway/

## Why I built it

I am writing a doctoral dissertation while working full time. My own Gantt chart has 13 phases and looks tidy. Every phase starts when the one before it ends, so a delay early on pushes back everything after it, and the chart cannot show that. I have also watched people in my program stall at the writing stage, long after the chart said they should be done. The chart was never wrong about the months. It was wrong about what a month contains.

## What it does

- **Gantt view vs real view.** Each phase's months are converted to hours at the pace your Gantt assumed, then scheduled onto your real weekly hours. An orange tick on each bar shows where the Gantt chart would have ended that phase.
- **Fatigue.** Productivity falls by a set percentage per month down to a floor you choose, so month 24 holds fewer useful hours than month 2.
- **Away weeks.** Holidays, travel and work crunches reduce or remove hours for a date range.
- **Probability of hitting your deadline.** Each phase has a low and a high multiplier. 5,000 seeded runs sample a triangular distribution per phase and report P50, P80 and P95 finish dates, the chance of finishing by your deadline, and a histogram.
- **Slip cascade.** Add extra weeks to one phase and see how far every later phase moves.
- **Progress.** Enter percent done per phase and the plan restarts from today's date.
- **Private.** Everything runs in the browser. Plans save to local storage and export or import as JSON.

Two templates ship with it: a 13-phase doctoral timeline, and a short side-project example. Phase names and durations in the first come from my own dissertation Gantt chart. The low and high multipliers are illustrative guesses, not measurements. Replace them with your own.

## Limits

- One person, one phase at a time. My chart overlaps interview recruitment with quantitative analysis. Runway runs them in sequence, which makes it slightly pessimistic.
- Phase uncertainty is independent between phases. In real life a bad stretch hits several phases at once, so the true tail is probably longer than P95 here.
- The fatigue curve is a straight line with a floor. It is a reasonable placeholder, not a fitted model.

## Run it

```
python3 -m http.server 8000   # then open http://localhost:8000
npm test                       # 13 engine tests, Node 18+
```

No dependencies and no build step. The engine (`src/engine.js`) has no DOM code, so it is tested directly with `node:test`.

## How the maths works

1. Capacity per week = sum of daily hours (reduced inside away ranges) × max(floor, 1 − decay × months elapsed).
2. A cumulative-hours curve converts hours of work to a fractional week and back, using binary search with linear interpolation.
3. Phase effort = months × 52/12 × planned hours per week. Phases are scheduled in order on that curve.
4. For the simulation, total remaining effort is sampled (triangular: low, likely, high) and mapped through the curve. Percentiles come from the sorted finishes. The seed is fixed, so results are reproducible.

## AI use

I used an AI coding assistant to help verify the code and tests. I chose the problem, the model and its limits, and I reviewed and ran the result. The phase list comes from my own timeline.
