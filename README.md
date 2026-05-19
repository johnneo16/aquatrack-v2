# AquaTrack v2

Real-time water distribution network monitoring dashboard. Simulates eight tanks across a residential society (main supplier + six towers + a clubhouse), streams live sensor readings over WebSockets, fires graded alerts, dispatches a tanker request when a tank stays critical, and visualises the whole topology as an interactive force-directed graph.

This is v2 of my final-year project, rebuilt from scratch with no AWS dependency and a portfolio-grade frontend.

## Highlights

- **Live simulation** — 8 tanks (1 supplier + 6 towers + clubhouse) wired together by a 7-pipe distribution graph. Sinusoidal daily demand, Gaussian noise, and a scenario engine (demand surges, supply drops, leaks, refills) that produces real shortages.
- **Tanker dispatch alerts** — when a tank stays critical for ~25s, the system fires a distinct `tanker_request` alert recommending extra water supply, and auto-resolves once the node recovers.
- **Force-directed topology** — D3 force simulation with drag-and-drop. Each node type has its own symbol: a domed water tower for the supplier, apartment blocks (with rooftop tanks!) for towers, a pavilion for the clubhouse. Water-level fills rise inside each container so the tank state is legible at a glance.
- **Per-node monitor** — clean semicircle SVG gauge, ECharts time-series chart with smooth lines, dual axes, gradient area fills, and a dataZoom slider, plus a live data table.
- **Alerts feed** — three severity tiers, filter chips, distinct visual treatment for tanker-dispatch alerts, summary counts.
- **Accessibility** — WCAG AA contrast, `:focus-visible` rings, `prefers-reduced-motion` and `prefers-contrast` support, ARIA landmarks.

## Tech Stack

| Layer | What | Why |
|------|------|-----|
| Backend | Node.js + Express + `ws` | Tiny, dependency-light, runs locally |
| Simulator | Pure JS, no external services | Deterministic-ish, easy to test |
| Frontend | Vanilla JS ES modules — **no framework** | Lean, fast, easy to read |
| Topology graph | D3 v7 (force simulation + drag) | Interactive, animated |
| Time-series charts | ECharts v5 | Built-in dataZoom, smooth animation |
| Icons | Lucide | Real icon library, not emoji |
| Fonts | Rajdhani + Source Code Pro | Industrial display + monospace |

## Architecture

```
┌────────────────────┐         WebSocket            ┌────────────────────┐
│  Node.js server    │ ◄──────────────────────────► │  Browser client    │
│                    │                              │                    │
│  simulator.js      │    init: { nodes, history,   │  dashboard.js      │
│   ├─ tick() every  │           config, pipes,     │  monitor.js        │
│   │  5 seconds     │           alerts }           │  alerts.js         │
│   ├─ scenario      │                              │  shared.js         │
│   │  engine        │    update: { nodes, pipes,   │                    │
│   └─ alert engine  │             alerts, events } │                    │
│                    │                              │                    │
│  server.js (Express + ws)                         │  D3, ECharts CDN   │
└────────────────────┘                              └────────────────────┘
```

- The simulator owns all state. Levels, history, alerts, and active scenario events live in a single in-memory `state` object.
- Every 5 s the server calls `sim.tick()`, broadcasts the update, and clients append it to their local history buffers (capped at 120 entries).
- On WebSocket connect, the client receives a snapshot of *everything* (`init`), so a refresh feels instant.

## Running it

```bash
npm install
npm start           # http://localhost:3000
npm run dev         # hot-reload via nodemon
npm test            # run the Node test runner over test/
```

Requires Node 18+ (uses the built-in `node:test` runner).

Pages:
- `/` — network overview (KPI cards + topology + node status)
- `/monitor.html` — per-node gauge, time-series, and data table
- `/alerts.html` — alert feed with filter chips

You can deep-link a specific node with `?node=zone_a`.

## Project structure

```
.
├── server.js              # Express + WebSocket server, broadcasts ticks
├── simulator.js           # State, tick(), scenario engine, alert engine
├── test/
│   └── simulator.test.js  # 13 unit tests (node:test runner)
├── public/
│   ├── index.html         # Dashboard
│   ├── monitor.html       # Per-node monitor
│   ├── alerts.html        # Alert feed
│   ├── css/main.css       # "Grid Zero" design system
│   └── js/
│       ├── shared.js      # AquaSocket, sidebar builder, utilities
│       ├── dashboard.js   # D3 force graph + KPI logic
│       ├── monitor.js     # Gauge + ECharts chart + table
│       └── alerts.js      # Alert rendering + filters
└── package.json
```

## Simulator design

The interesting parts:

- **Cascading shortage** — consumers refill from the supplier proportional to supplier health (`inflow = base * supplierHealth`). When the supplier itself drops, every downstream tank starves at once — exactly what you'd see in a real network.
- **Scenario events** — weighted random pool of demand surges, supply interruptions, leaks, and refills. Each event lasts a random number of ticks and modifies both drift and flow on a single node.
- **Tanker request streak** — a sustained-critical detector keyed off `criticalStreak[nodeId]`. Once a node has been critical for 5 consecutive ticks (~25 s), a `tanker_request` alert fires, distinct from the underlying `level` alert. The request auto-resolves when the node returns to normal.
- **Backfilled prewarm** — `prewarm(120)` runs 120 ticks with synthetic timestamps spaced 5 s apart, so a fresh client sees 10 minutes of believable history on first connect.

## Testing

```bash
npm test
```

Covers (via `node:test`):
- Config / topology shape — 8 nodes, every zone reachable from supplier
- `tick()` correctness — status enum, level bounds, no NaNs
- `forcedTs` and prewarm backfill — timestamps spaced 5 s apart
- Alert engine — de-duplication, tanker_request shape, no orphan severities
- History cap — never grows past 120 entries
- Numeric safety after extended runs — levels stay in [2, 98]

## Design notes

The visual language is called "Grid Zero":
- Near-black background (`#080808`) with a faint engineering-grid texture
- Safety-orange (`#ff6600`) as the single dominant accent
- Sharp 4 px corners, solid borders
- Rajdhani for UI text, Source Code Pro for numerics
- Status colour traffic-lights the whole UI (rings on nodes, fill rectangles inside building shapes, badges, sidebar pips)

Each topology icon is an intentional silhouette rather than a primitive — the supplier reads as a municipal reservoir, towers read as apartments, the clubhouse reads as a pavilion. The level fill rises inside each container, animating on every tick.

## License

MIT
