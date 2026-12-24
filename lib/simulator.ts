import { addDays, dayOfMonth, localToday } from './dates';
import { clockTime, duration } from './format';
import { machineName, MACHINES } from './machines';
import { REQUEST_SIZES } from './requests';
import type {
  EventKind, ExtraRequest, Incident, MonthTotals, Pipe, Reading, RequestResult, SiteState, Tank, TankSpec, Tanker, TankerResult, Update,
} from './types';

// Volumes are kL (1 kL = 1 m³), rates are kL per hour, time is minutes since
// midnight of day 0. A tank's volume changes only by inflow - use - leak +
// tanker deliveries, so every number on screen can be checked against another.

// `inlet` is the size of the tank's own valve relative to its average use.
type Volumes = Record<string, number>;
type Fault = { kind: EventKind; nodeId: string; amount: number; startedAt: number; endsAt: number; machine?: string };
type Conditions = { city: number; extra: number; open: Volumes; use: Volumes; leak: Volumes };
type Rates = { use: Volumes; leak: Volumes; inflow: Volumes; pipeFlow: Volumes };
type Projection = { dryInMinutes: number | null; points: number[] };

const SPECS: Record<string, Omit<TankSpec, 'id'>> = {
  main: { name: 'Main supply', type: 'supply', capacity: 320, maxDepth: 4.0, dailyUse: 0, inlet: 0 },
  'tower-a': { name: 'Tower A', type: 'building', capacity: 60, maxDepth: 3.0, dailyUse: 62, inlet: 1.12 },
  'tower-b': { name: 'Tower B', type: 'building', capacity: 55, maxDepth: 3.0, dailyUse: 58, inlet: 1.06 },
  'tower-c': { name: 'Tower C', type: 'building', capacity: 40, maxDepth: 2.5, dailyUse: 42, inlet: 1.15 },
  'tower-d': { name: 'Tower D', type: 'building', capacity: 50, maxDepth: 2.8, dailyUse: 52, inlet: 1.04 },
  'tower-e': { name: 'Tower E', type: 'building', capacity: 35, maxDepth: 2.4, dailyUse: 36, inlet: 1.1 },
  'tower-f': { name: 'Tower F', type: 'building', capacity: 45, maxDepth: 2.6, dailyUse: 46, inlet: 1.07 },
  clubhouse: { name: 'Clubhouse', type: 'building', capacity: 20, maxDepth: 1.8, dailyUse: 18, inlet: 1.05 },
};
export const NODES: Record<string, TankSpec> = Object.fromEntries(
  Object.entries(SPECS).map(([id, spec]) => [id, { id, ...spec }])
);
// `Object.hasOwn`, so that names like "constructor" are not tanks.
export const isTank = (id: string) => Object.hasOwn(NODES, id);

// Each building has exactly one feed. A pipe carries the water for its own
// building and everything downstream of it.
export const PIPES: Pipe[] = [
  { from: 'main', to: 'tower-a', capacity: 3.1 },
  { from: 'main', to: 'tower-b', capacity: 8.4 },
  { from: 'main', to: 'tower-d', capacity: 4.4 },
  { from: 'tower-b', to: 'tower-c', capacity: 2.1 },
  { from: 'tower-b', to: 'tower-f', capacity: 3.3 },
  { from: 'tower-d', to: 'tower-e', capacity: 1.8 },
  { from: 'tower-f', to: 'clubhouse', capacity: 0.9 },
];

const BUILDINGS = Object.keys(NODES).filter(id => NODES[id].type === 'building');
const FEED: Record<string, Pipe> = Object.fromEntries(PIPES.map(p => [p.to, p]));
const CHILDREN: Record<string, Pipe[]> = Object.fromEntries(
  Object.keys(NODES).map(id => [id, PIPES.filter(p => p.from === id)])
);

const DAILY_USE = BUILDINGS.reduce((sum, id) => sum + NODES[id].dailyUse, 0);
const CITY_SUPPLY = 15;       // kL/h, about 15% above average daily use
const CITY_PIPE = 25;         // kL/h, the most V0 can carry
const EXTRA_FLOW = 10;        // kL/h, what the city adds when it accepts a request
const ACCEPT_MINUTES = 60;    // from asking to an answer
const START_MINUTES = 60;     // from the answer to extra flow
const GIVE_UP_MINUTES = 720;  // extra flow stops after this, even if short
const MAX_REQUESTS = 6;
const FILL_TARGET = 0.95;     // float valves close here
export const TANKER_KL = 10;
export const TANKER_MINUTES = 45;
const FORECAST_HOURS = 24;
const FORECAST_STEP = 12;     // minutes
const HISTORY_STEP = 5;       // minutes
export const HISTORY_LENGTH = 288;   // 24 h
export const MAX_INCIDENTS = 40;
const EMPTY = 0.01;           // kL, treated as dry

// Hours until dry
const CRITICAL_HOURS = 6;
const WARNING_HOURS = 12;
const CLEAR_HOURS = 15;       // must recover past this before an incident closes

type Range = [number, number];
const EVENT_KINDS: { kind: EventKind; weight: number; hours: Range; amount: Range }[] = [
  { kind: 'blockage', weight: 4, hours: [5, 10], amount: [0.1, 0.4] }, // share of pipe still open
  { kind: 'surge', weight: 3, hours: [2, 5], amount: [1.4, 1.9] },      // multiple of normal use
  { kind: 'leak', weight: 2, hours: [3, 7], amount: [0.6, 1.5] },       // kL/h lost
  { kind: 'supply_cut', weight: 1, hours: [3, 6], amount: [0.1, 0.4] }, // share of city supply left
];

// Morning, midday and evening peaks, normalised to a daily mean of 1.
function rawCurve(hour: number) {
  const peak = (mid: number, width: number) => {
    const d = Math.abs(((hour - mid + 36) % 24) - 12);
    return Math.exp(-(d * d) / (2 * width * width));
  };
  return 0.45 + 1.5 * peak(7.5, 1.4) + 0.35 * peak(13, 1.5) + 1.25 * peak(19.5, 1.7);
}
const CURVE_MEAN = Array.from({ length: 1440 }, (_, m) => rawCurve(m / 60)).reduce((a, b) => a + b) / 1440;
const useFactor = (minutes: number) => rawCurve((minutes / 60) % 24) / CURVE_MEAN;

// Small seedable generator (mulberry32) so tests and demos can be replayed.
function createRandom(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const round = (v: number, digits: number) => Number(v.toFixed(digits));

function conditionsFrom(events: Fault[]): Conditions {
  const c: Conditions = { city: 1, extra: 0, open: {}, use: {}, leak: {} };
  for (const e of events) {
    if (e.kind === 'supply_cut') c.city = Math.min(c.city, e.amount);
    if (e.kind === 'blockage') c.open[e.nodeId] = e.amount;
    if (e.kind === 'surge') c.use[e.nodeId] = e.amount;
    if (e.kind === 'leak') c.leak[e.nodeId] = e.amount;
  }
  return c;
}

// Advances `volumes` in place by dt hours and returns the average rates that
// were actually achieved. Used by both the live clock and the forecast.
function advance(volumes: Volumes, minutes: number, dt: number, conditions: Conditions): Rates {
  const factor = useFactor(minutes);
  const use: Volumes = {}, leak: Volumes = {}, inflow: Volumes = {}, want: Volumes = {}, pipeFlow: Volumes = {};

  for (const id of BUILDINGS) {
    const n = NODES[id];
    const demand = (n.dailyUse / 24) * factor * (conditions.use[id] ?? 1);
    const loss = conditions.leak[id] ?? 0;
    // The inlet valve is sized to the building. Without this limit a tank that
    // is refilling would take everything and starve the buildings after it.
    const refill = (n.capacity * FILL_TARGET - volumes[id]) / dt + demand + loss;
    want[id] = Math.max(0, Math.min(refill, (n.dailyUse / 24) * n.inlet));
    use[id] = demand;
    leak[id] = loss;
  }

  // What each pipe could carry, limited by its own capacity and everything
  // below it.
  const pull: Volumes = {};
  const request = (id: string): number => {
    let total = want[id];
    for (const p of CHILDREN[id]) total += request(p.to);
    pull[id] = Math.min(total, FEED[id].capacity * (conditions.open[id] ?? 1));
    return pull[id];
  };
  const roots = CHILDREN.main;
  const asked = roots.reduce((sum, p) => sum + request(p.to), 0);

  const cityMax = CITY_SUPPLY * conditions.city + conditions.extra;
  const available = volumes.main / dt + cityMax;
  const share = asked > available ? available / asked : 1;

  // Hand the water down, split in proportion to what was asked for.
  const deliver = (id: string, amount: number) => {
    pipeFlow[id] = amount;
    const below = CHILDREN[id];
    const total = want[id] + below.reduce((sum, p) => sum + pull[p.to], 0);
    const ratio = total > 0 ? amount / total : 0;
    inflow[id] = want[id] * ratio;
    for (const p of below) deliver(p.to, pull[p.to] * ratio);
  };
  for (const p of roots) deliver(p.to, pull[p.to] * share);

  for (const id of BUILDINGS) {
    const before = volumes[id];
    const supply = before / dt + inflow[id];
    const drain = use[id] + leak[id];
    // A dry tank can only pass on what arrives.
    if (drain > supply) {
      use[id] *= supply / drain;
      leak[id] *= supply / drain;
    }
    volumes[id] = Math.max(0, before + (inflow[id] - use[id] - leak[id]) * dt);
  }

  const out = asked * share;
  const room = (NODES.main.capacity - volumes.main) / dt + out;
  const city = Math.min(cityMax, room);
  volumes.main = Math.max(0, volumes.main + (city - out) * dt);
  inflow.main = city;
  use.main = out;
  leak.main = 0;

  return { use, leak, inflow, pipeFlow };
}

const isRunning = (r: ExtraRequest) => r.startsAt !== null && r.closedAt === null;
// The part of the city's flow above what it was sending anyway.
const extraIn = (r: Rates, c: Conditions) => Math.max(0, r.inflow.main - CITY_SUPPLY * c.city);

type Options = { seed?: number; startMinutes?: number; randomEvents?: boolean; today?: string };

export function createSimulator({ seed = Date.now(), startMinutes = 18 * 60 + 20, randomEvents = true, today = localToday() }: Options = {}) {
  const random = createRandom(seed);
  const between = ([lo, hi]: Range) => lo + random() * (hi - lo);

  let clock = startMinutes;
  let nextId = 1;
  let events: Fault[] = [];
  let tankers: Tanker[] = [];
  let incidents: Incident[] = [];
  let requests: ExtraRequest[] = [];
  const emptyMonth = (): MonthTotals => ({ city: 0, used: Object.fromEntries(BUILDINGS.map(id => [id, 0])), tankers: 0 });
  let month = emptyMonth();
  const volumes: Volumes = Object.fromEntries(
    Object.values(NODES).map(n => [n.id, n.capacity * (n.type === 'supply' ? 0.8 : 0.85)])
  );
  let rates = advance({ ...volumes }, clock, 1 / 60, conditionsFrom(events));
  let forecast = runForecast(true);
  const history: Record<string, Reading[]> = Object.fromEntries(Object.keys(NODES).map(id => [id, []]));

  function updateRequests() {
    for (const r of requests) {
      if (r.closedAt !== null) continue;
      if (r.startsAt === null) {
        if (clock < r.sentAt + ACCEPT_MINUTES) continue;
        r.startsAt = clock + START_MINUTES;
        r.updates.push({ at: clock, text: `Accepted, extra flow from ${clockTime(r.startsAt)}` });
      } else if (r.received >= r.amount - 0.01 || clock >= r.startsAt + GIVE_UP_MINUTES) {
        r.closedAt = clock;
        const all = r.received >= r.amount - 0.01;
        r.updates.push({ at: clock, text: `${all ? '' : `${Math.round(r.received)} of `}${r.amount} kL received, measured at V0` });
      }
    }
  }

  function requestExtra(amount: unknown): RequestResult {
    if (typeof amount !== 'number' || !REQUEST_SIZES.includes(amount)) {
      return { ok: false, code: 'invalid', error: `Ask for ${REQUEST_SIZES.join(', ')} kL` };
    }
    if (requests.some(r => r.closedAt === null)) {
      return { ok: false, code: 'conflict', error: 'The city is still working on the last request' };
    }
    const request: ExtraRequest = {
      id: nextId++, amount, received: 0, sentAt: clock, date: today, startsAt: null, closedAt: null,
      updates: [{ at: clock, text: 'Sent to the ward office' }],
    };
    requests = [request, ...requests].slice(0, MAX_REQUESTS);
    return { ok: true, request };
  }

  function runForecast(withTankers: boolean) {
    const v = { ...volumes };
    const conditions = conditionsFrom(events);
    const grants = requests.filter(isRunning).map(r => ({ from: r.startsAt!, left: r.amount - r.received }));
    const pending = withTankers ? tankers.map(t => ({ ...t, done: false })) : [];
    const out: Record<string, Projection> = Object.fromEntries(Object.keys(NODES).map(id => [id, { dryInMinutes: null, points: [volumes[id]] }]));
    for (let m = 0; m < FORECAST_HOURS * 60; m += FORECAST_STEP) {
      const before = { ...v };
      const dt = FORECAST_STEP / 60;
      const grant = grants.find(g => g.from <= clock + m && g.left > 0);
      conditions.extra = grant ? Math.min(EXTRA_FLOW, grant.left / dt) : 0;
      const r = advance(v, clock + m, dt, conditions);
      if (grant) grant.left -= extraIn(r, conditions) * dt;
      for (const id of Object.keys(NODES)) {
        if (v[id] <= EMPTY && out[id].dryInMinutes === null) {
          const drop = (r.use[id] + r.leak[id] - r.inflow[id]) / 60;
          const wait = before[id] > EMPTY && drop > 0 ? Math.min(FORECAST_STEP, before[id] / drop) : 0;
          out[id].dryInMinutes = m + wait;
        }
      }
      for (const t of pending) {
        if (!t.done && t.arrivesAt <= clock + m + FORECAST_STEP) {
          v[t.nodeId] = Math.min(NODES[t.nodeId].capacity, v[t.nodeId] + t.volume);
          t.done = true;
        }
      }
      for (const id of Object.keys(NODES)) out[id].points.push(v[id]);
    }
    return out;
  }

  // What is wrong with a machine, if anything.
  function problemWith(machine: string): string | null {
    const fault = events.findLast(e => e.machine === machine);
    if (!fault) return null;
    const flow = `${rates.pipeFlow[fault.nodeId].toFixed(1)} of ${FEED[fault.nodeId].capacity.toFixed(1)} kL/h`;
    return machine.startsWith('P') ? `Running weak, moving ${flow}` : `Stuck, letting through ${flow}`;
  }

  // The most upstream problem explains the shortage best, so walk from the
  // tank towards the main supply and keep the last blocked machine found.
  function causeFor(id: string): string | null {
    const c = conditionsFrom(events);
    if (id !== 'main') {
      if (c.leak[id]) return `About ${round(c.leak[id], 1)} kL/h is leaking from the tank`;
      let blocked: string | null = null;
      for (let at = id; at !== 'main'; at = FEED[at].from) if (c.open[at] !== undefined) blocked = at;
      if (blocked) {
        const fault = events.findLast(e => e.kind === 'blockage' && e.nodeId === blocked)!;
        const machine = MACHINES.find(m => m.id === fault.machine)!;
        const problem = problemWith(machine.id)!;
        return `${machineName(machine)} for ${NODES[blocked].name} is ${problem[0].toLowerCase()}${problem.slice(1)}`;
      }
      if (c.use[id]) return `Use is ${c.use[id].toFixed(1)} times normal for this hour`;
    }
    if (c.city < 1) return `City supply is down to ${(CITY_SUPPLY * c.city).toFixed(1)} of ${CITY_SUPPLY} kL/h`;
    return null;
  }

  const openIncident = (id: string) => incidents.find(i => i.nodeId === id && i.resolvedAt === null);
  const note = (incident: Incident | undefined, kind: Update['kind'], text: string) => {
    if (incident) incident.updates.push({ at: clock, kind, text });
  };

  function severityFor(id: string): Tank['status'] {
    const dry = forecast[id].dryInMinutes;
    if (dry === null || dry >= WARNING_HOURS * 60) return 'normal';
    return dry < CRITICAL_HOURS * 60 ? 'critical' : 'warning';
  }

  function updateIncidents() {
    for (const id of Object.keys(NODES)) {
      const dry = forecast[id].dryInMinutes;
      const severity = severityFor(id);
      let incident = openIncident(id);
      if (!incident) {
        if (severity === 'normal' || dry === null) continue;
        incident = {
          id: nextId++, nodeId: id, nodeName: NODES[id].name, severity,
          openedAt: clock, resolvedAt: null, ranDry: false, updates: [],
        };
        incidents.push(incident);
        const cause = causeFor(id);
        note(incident, severity, `Forecast to run dry in ${duration(dry)}${cause ? `. ${cause}` : ''}`);
      } else if (severity === 'critical' && incident.severity === 'warning') {
        incident.severity = 'critical';
        note(incident, 'critical', `Less than ${CRITICAL_HOURS} hours of water left`);
      } else if (severity !== 'critical') {
        incident.severity = 'warning';
      }
      if (volumes[id] <= EMPTY && !incident.ranDry) {
        incident.ranDry = true;
        note(incident, 'critical', 'Tank is dry');
      }
      if (dry === null || dry > CLEAR_HOURS * 60) {
        incident.resolvedAt = clock;
        note(incident, 'resolved', `Recovered, ${Math.round((volumes[id] / NODES[id].capacity) * 100)}% full`);
      }
    }
    const excess = incidents.length - MAX_INCIDENTS;
    if (excess > 0) {
      let drop = excess;
      incidents = incidents.filter(i => i.resolvedAt === null || drop-- <= 0);
    }
  }

  function deliverTankers() {
    for (const t of tankers.filter(x => x.arrivesAt <= clock)) {
      const added = Math.min(t.volume, NODES[t.nodeId].capacity - volumes[t.nodeId]);
      volumes[t.nodeId] += added;
      month.tankers += 1;
      note(openIncident(t.nodeId), 'delivered', `Tanker delivered ${round(added, 1)} kL`);
    }
    tankers = tankers.filter(t => t.arrivesAt > clock);
  }

  function trigger(kind: EventKind, nodeId: string, { hours, amount, at = 'valve' }: { hours: number; amount: number; at?: 'pump' | 'valve' }) {
    if (kind !== 'supply_cut' && !BUILDINGS.includes(nodeId)) throw new Error(`Not a building: ${nodeId}`);
    const machine = kind === 'blockage' ? MACHINES.find(m => m.feeds === nodeId && m.kind === at)?.id : undefined;
    if (kind === 'blockage' && !machine) throw new Error(`No ${at} feeds ${nodeId}`);
    events.push({ kind, nodeId: kind === 'supply_cut' ? 'main' : nodeId, amount, startedAt: clock, endsAt: clock + hours * 60, machine });
  }

  function maybeSpawnEvent() {
    // One roll a minute, about one event every three hours.
    if (random() > 1 / 180 || events.length >= 2) return;
    let pick = random() * EVENT_KINDS.reduce((sum, k) => sum + k.weight, 0);
    const kind = EVENT_KINDS.find(k => (pick -= k.weight) <= 0) ?? EVENT_KINDS[0];
    const nodeId = kind.kind === 'supply_cut' ? 'main' : BUILDINGS[Math.floor(random() * BUILDINGS.length)];
    if (events.some(e => e.nodeId === nodeId)) return;
    const at = FEED[nodeId]?.from === 'main' && random() < 0.5 ? 'pump' : 'valve';
    trigger(kind.kind, nodeId, { hours: between(kind.hours), amount: between(kind.amount), at });
  }

  function record() {
    for (const id of Object.keys(NODES)) {
      const { at, level, volume, inflow, use } = reading(id);
      history[id].push({ at, level, volume, inflow, use });
      if (history[id].length > HISTORY_LENGTH) history[id].shift();
    }
  }

  function reading(id: string) {
    const n = NODES[id];
    const share = volumes[id] / n.capacity;
    return {
      at: clock,
      level: round(share * 100, 1),
      depth: round(share * n.maxDepth, 2),
      volume: round(volumes[id], 1),
      inflow: round(rates.inflow[id], 2),
      use: round(rates.use[id], 2),
      leak: round(rates.leak[id], 2),
    };
  }

  // Advances the site by one simulated minute.
  function tick() {
    if (randomEvents) maybeSpawnEvent();
    const conditions = conditionsFrom(events);
    const running = requests.find(r => isRunning(r) && r.startsAt! <= clock);
    if (running) conditions.extra = Math.min(EXTRA_FLOW, (running.amount - running.received) * 60);
    rates = advance(volumes, clock, 1 / 60, conditions);
    if (running) running.received += extraIn(rates, conditions) / 60;
    clock += 1;
    if (clock % 1440 === 0) {
      today = addDays(today, 1);
      if (dayOfMonth(today) === 1) month = emptyMonth();
    }
    month.city += rates.inflow.main / 60;
    for (const id of BUILDINGS) month.used[id] += rates.use[id] / 60;
    updateRequests();
    events = events.filter(e => e.endsAt > clock);
    deliverTankers();
    forecast = runForecast(true);
    updateIncidents();
    if (clock % HISTORY_STEP === 0) record();
    return getState();
  }

  function sendTanker(nodeId: string): TankerResult {
    if (!isTank(nodeId)) return { ok: false, code: 'not_found', error: 'No such tank' };
    if (tankers.some(t => t.nodeId === nodeId)) {
      return { ok: false, code: 'conflict', error: `A tanker is already on its way to ${NODES[nodeId].name}` };
    }
    const tanker = { id: nextId++, nodeId, volume: TANKER_KL, sentAt: clock, arrivesAt: clock + TANKER_MINUTES };
    tankers.push(tanker);
    note(openIncident(nodeId), 'tanker', `Tanker sent with ${TANKER_KL} kL`);
    forecast = runForecast(true);
    return { ok: true, tanker };
  }

  function cancelTanker(nodeId: string): TankerResult {
    if (!tankers.some(t => t.nodeId === nodeId)) {
      return { ok: false, code: 'not_found', error: 'No tanker is on its way to that tank' };
    }
    tankers = tankers.filter(t => t.nodeId !== nodeId);
    note(openIncident(nodeId), 'cancelled', 'Tanker cancelled');
    forecast = runForecast(true);
    return { ok: true };
  }

  function getState(): SiteState {
    const percent = (id: string, points: number[]) => points.map(v => round((v / NODES[id].capacity) * 100, 1));
    const baseline = tankers.length ? runForecast(false) : null;
    const { open, city } = conditionsFrom(events);
    const cut = events.find(e => e.kind === 'supply_cut');
    const shortfall = DAILY_USE / 24 - CITY_SUPPLY * city;
    const nodes: Record<string, Tank> = {};
    for (const [id, n] of Object.entries(NODES)) {
      const dry = forecast[id].dryInMinutes;
      nodes[id] = {
        ...reading(id), id, name: n.name, type: n.type, capacity: n.capacity, maxDepth: n.maxDepth,
        status: severityFor(id),
        dryInMinutes: dry === null ? null : Math.round(dry),
        cause: causeFor(id),
        forecast: percent(id, forecast[id].points),
        forecastWithoutTanker: baseline && tankers.some(t => t.nodeId === id) ? percent(id, baseline[id].points) : null,
      };
    }
    return {
      clock,
      forecastStep: FORECAST_STEP,
      nodes,
      pipes: PIPES.map(p => ({ ...p, flow: round(rates.pipeFlow[p.to], 2), open: open[p.to] ?? 1 })),
      machines: MACHINES.map(m => ({
        ...m,
        flow: round(m.feeds === 'main' ? rates.inflow.main : rates.pipeFlow[m.feeds], 2),
        capacity: m.feeds === 'main' ? CITY_PIPE : FEED[m.feeds].capacity,
        problem: problemWith(m.id),
      })),
      citySupply: {
        rate: round(rates.inflow.main, 2), normal: CITY_SUPPLY, open: city,
        since: cut?.startedAt ?? null,
        lastsHours: cut && shortfall > 0 ? Math.round(volumes.main / shortfall) : null,
      },
      requests: requests.map(r => ({ ...r, received: round(r.received, 1), updates: r.updates.slice() })),
      today,
      dailyUse: DAILY_USE,
      month: {
        city: round(month.city, 1),
        used: Object.fromEntries(Object.entries(month.used).map(([id, v]) => [id, round(v, 1)])),
        tankers: month.tankers,
      },
      tankers: tankers.map(t => ({ ...t })),
      incidents: incidents.map(i => ({ ...i, updates: i.updates.slice() })).reverse(),
    };
  }

  // Readings after `since`, for every tank.
  function getHistory(since = -Infinity): Record<string, Reading[]> {
    return Object.fromEntries(Object.entries(history).map(([id, rows]) => [id, rows.filter(r => r.at > since)]));
  }

  return {
    setRandomEvents(on: boolean) { randomEvents = on; },
    tick, trigger, requestExtra, sendTanker, cancelTanker, getState, getHistory,
    // Stands in for the part of the month before the site was switched on: an
    // average day for each day gone, and requests made in the weeks before.
    backfill() {
      const days = dayOfMonth(today) - 1;
      month.city += DAILY_USE * days;
      for (const id of BUILDINGS) month.used[id] += NODES[id].dailyUse * days;
      if (days) month.tankers += 4;
      const midnight = clock - (clock % 1440);
      const past = (daysAgo: number, amount: number, received: number, steps: [number, string][]): ExtraRequest => {
        const updates = steps.map(([minutes, text]) => ({ at: midnight - daysAgo * 1440 + minutes, text }));
        return {
          id: nextId++, amount, received, date: addDays(today, -daysAgo), updates,
          sentAt: updates[0].at, startsAt: updates[1].at, closedAt: updates[updates.length - 1].at,
        };
      };
      requests.push(
        past(12, 60, 60, [[435, 'Sent to the ward office'], [520, 'Accepted, extra flow from 09:40'], [945, '60 kL received, measured at V0']]),
        past(26, 40, 25, [[560, 'Sent to the ward office'], [800, 'No reply, so we called the office'], [1125, '25 of 40 kL received, measured at V0']]),
      );
    },
    setVolume(id: string, kl: number) { volumes[id] = Math.max(0, Math.min(NODES[id].capacity, kl)); forecast = runForecast(true); },
  };
}

export type Simulator = ReturnType<typeof createSimulator>;

// The demo opens at 18:20 with a day of history and a real problem to solve:
// the valve at Tower C has been stuck nearly shut since the early hours. A slow
// leak at Tower D and a busy evening at the Clubhouse are worth watching too,
// and the city cut its supply an hour ago.
export function createDemo({ seed, today = localToday() }: { seed?: number; today?: string } = {}): Simulator {
  const sim = createSimulator({ seed, startMinutes: 18 * 60 + 20, randomEvents: false, today: addDays(today, -1) });
  for (let m = 0; m < 1440; m++) {
    if (m === 340) sim.backfill(); // midnight
    if (m === 1380) sim.trigger('supply_cut', 'main', { hours: 10, amount: 0.3 });
    if (m === 330) sim.trigger('blockage', 'tower-c', { hours: 26, amount: 0.15 });
    if (m === 1200) sim.trigger('surge', 'clubhouse', { hours: 8, amount: 1.8 });
    if (m === 900) sim.trigger('leak', 'tower-d', { hours: 12, amount: 0.7 });
    sim.tick();
  }
  // From here on, faults arrive by themselves.
  sim.setRandomEvents(true);
  return sim;
}
