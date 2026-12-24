# AquaTrack

AquaTrack tells a housing society which building will run out of water first, how long it has, and why. If the time is short, you can send a tanker and see straight away how much time it buys.

![The overview: Tower C runs dry in 3 h 10 min, with the site drawing, forecast and ranking](docs/overview.jpg)

This is a rebuild of my final-year project. The original depended on AWS. This version runs on a laptop with no cloud account. The readings are simulated, there are no physical sensors behind it.

## What it does

- **Forecasts the shortage.** Each tank is projected 24 hours ahead using the hour-by-hour pattern of use, so an evening peak counts for more than a quiet night.
- **Names the cause.** A stuck valve, a weak pump, a leak, heavy use or a cut in the city supply. If the fault is upstream, the alert points there and not at the tank that happens to be low.
- **Lets you act.** Send or cancel a tanker. The chart shows the forecast with it and without it.
- **Deals with the city.** See when the municipality cuts the supply and how long storage lasts, ask for extra water, and check how much really arrived.
- **Checks the bills.** Each bill is set against the site's own meter, with the expected cost of this month, a share for each building and a letter to query a wrong bill.
- **Keeps a record.** Each alert has a timeline: opened, worsened, tanker sent, delivered, recovered.

There is also a page to book a setup visit, with the sensors and controllers a real site would need, counted by the number of buildings. It is a demo: the form sends and saves nothing, and the app does not read real sensors yet.

The site drawing is live. Water stands at its real level in each tank, pipes thicken with flow, and a failed pump or valve turns red. Each carries a tag such as P2 or V3, and the list below the drawing says where it is and what to check first. Buildings can be dragged along the ground, or moved with the arrow keys, and their pipes follow.

| Tank | Alerts |
|---|---|
| ![Level, forecast and readings for one tank](docs/tank.jpg) | ![An open alert with its timeline](docs/alerts.jpg) |

| City supply | Bills |
|---|---|
| ![Flow from the city, a request for extra water and past requests](docs/supply.jpg) | ![City bills against the meter, and the share of each building](docs/bills.jpg) |

## Run it

Needs Node 20.9 or later.

```bash
npm install
npm run dev
```

Then open http://localhost:3000. The demo opens at 18:20 with a day of history and the valve at Tower C stuck nearly shut, an hour after the city cut its supply. One simulated minute passes each second.

```bash
npm run build && npm start   # production
npm test
npm run typecheck
```

## How the simulation works

Water only moves, it is never made up. In every tank, each minute:

```
change in volume = inflow - use - leaks + tanker deliveries
```

- **Network.** The city fills the main supply, which feeds Towers A, B and D. Tower B feeds C and F, D feeds E, and F feeds the Clubhouse. A fault at B is felt by everything after it.
- **Limits.** Each pipe has a capacity and each tank has an inlet valve that closes at 95%. When there is too little to go round, what is available is shared in proportion to what was asked for.
- **Use.** Peaks at 07:30, 13:00 and 19:30, scaled to each building's daily use.
- **Extra water.** The simulated city accepts a request after an hour, and an hour later adds up to 10 kL/h at the city valve until the amount has arrived. The forecast counts it from the moment it is accepted.
- **Bills.** Use is metered from the flows. Prices are examples in rupees, set at the top of `lib/bills.ts`. Past months are made up. Nothing is sent to a real municipality and nothing is paid.
- **Faults.** Weak pumps, stuck valves, surges, leaks and supply cuts arrive at random. A seed replays the same week exactly.
- **Forecast.** The same function that advances the live site is run 24 hours ahead. It assumes current faults continue, so it is a "if nothing changes" forecast.

An alert opens at 12 hours of water left, turns critical at 6, and closes above 15. The gap stops it flickering open and shut.

## Tests

The tests force the failures and don't wait for them to happen by chance: a fully stuck valve, an empty main supply, a tanker into a nearly full tank, a second tanker to the same tank. One checks that every tank's change in volume matches its flows. Another runs the forecast, then lets time pass to see whether the tank really does run dry when predicted. The live feed, the tanker routes and the drag layout are covered too.

## How it is built

Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4 and Motion.

```
app/
  page.tsx, tanks/, alerts/,      Pages
  supply/, bills/, setup/
  api/live                        Live feed
  api/tankers/[id]                PUT sends a tanker, DELETE cancels it
  api/requests                    POST asks the city for extra water
components/
  site-provider.tsx               Holds the live state for every page
  site-drawing.tsx                The draggable site drawing
  level-chart.tsx                 Level, forecast and scrubbing
  ui/                             Button, card, segmented control
lib/
  simulator.ts                    Water balance, faults, forecast, alerts, tankers
  machines.ts                     Pumps and valves, and where they are
  bills.ts                        Prices, past bills and this month's cost
  site.ts                         The one running site and its subscribers
test/
```

- **First paint is real.** The server renders the current levels into the page, so there is no loading state.
- **One live connection.** The feed uses server-sent events, held open in the root layout while you move between pages. Each event carries a cursor. After a dropped connection the browser sends it back and gets only the readings it missed.
- **Dragging skips React.** Building positions are Motion values, so a drag moves the building and re-routes its pipes without rendering components.
- **Colours are design tokens** with shadcn/ui names, so components from 21st.dev fit the palette as they are.

### Hosting

The site lives in the memory of one Node process, so host it somewhere that keeps one running: a small server, a container, Railway, Render or Fly. On serverless hosts such as Vercel, each instance would run a separate site and visitors would see different levels. That would need the state moved to a shared store. A restart begins the demo again.

## Credits

The alert timeline is adapted from [Incident Status Timeline](https://21st.dev/@cnippet-dev/components/incident-status-timeline) and the chart's scrubbing from [Line Chart](https://21st.dev/@kuratlielia/components/line-chart), both on 21st.dev. Icons are from [Lucide](https://lucide.dev) and the typeface is IBM Plex Sans.

## License

MIT
