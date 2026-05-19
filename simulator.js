'use strict';

// Society building distribution: 1 main supplier feeds 7 building tanks.
// Each zone represents a residential block / society tower with its own
// underground or rooftop tank.
const NODE_CONFIG = {
  supplier: {
    id: 'supplier',
    name: 'Main Supplier',
    type: 'supplier',
    capacity: 15000,
    maxDepth: 6.0,
    baseLevel: 80,
    peakHours: [],
    icon: 'source',
  },
  zone_a: {
    id: 'zone_a', name: 'Tower A', type: 'consumer',
    capacity: 3000, maxDepth: 3.0, baseLevel: 62,
    peakHours: [7, 8, 18, 19, 20], icon: 'consumer',
  },
  zone_b: {
    id: 'zone_b', name: 'Tower B', type: 'consumer',
    capacity: 2500, maxDepth: 2.5, baseLevel: 55,
    peakHours: [6, 7, 12, 13, 19, 20], icon: 'consumer',
  },
  zone_c: {
    id: 'zone_c', name: 'Tower C', type: 'consumer',
    capacity: 1800, maxDepth: 2.0, baseLevel: 48,
    peakHours: [8, 9, 17, 18, 19], icon: 'consumer',
  },
  zone_d: {
    id: 'zone_d', name: 'Tower D', type: 'consumer',
    capacity: 2200, maxDepth: 2.5, baseLevel: 58,
    peakHours: [7, 8, 19, 20, 21], icon: 'consumer',
  },
  zone_e: {
    id: 'zone_e', name: 'Tower E', type: 'consumer',
    capacity: 1500, maxDepth: 2.0, baseLevel: 52,
    peakHours: [6, 7, 8, 18, 19], icon: 'consumer',
  },
  zone_f: {
    id: 'zone_f', name: 'Tower F', type: 'consumer',
    capacity: 2000, maxDepth: 2.5, baseLevel: 60,
    peakHours: [7, 8, 9, 19, 20], icon: 'consumer',
  },
  zone_g: {
    id: 'zone_g', name: 'Clubhouse', type: 'consumer',
    capacity: 1200, maxDepth: 1.8, baseLevel: 55,
    peakHours: [10, 11, 17, 18, 19, 20], icon: 'consumer',
  },
};

// Distribution topology — supplier feeds two manifolds (A,D = high-pressure
// trunk; B = sub-main feeding C,F,G; E branches from D)
const PIPES = [
  { id: 'p1', from: 'supplier', to: 'zone_a', capacity: 450, lengthKm: 2.3 },
  { id: 'p2', from: 'supplier', to: 'zone_b', capacity: 380, lengthKm: 1.8 },
  { id: 'p3', from: 'supplier', to: 'zone_d', capacity: 360, lengthKm: 2.1 },
  { id: 'p4', from: 'zone_b',   to: 'zone_c', capacity: 200, lengthKm: 0.9 },
  { id: 'p5', from: 'zone_b',   to: 'zone_f', capacity: 220, lengthKm: 1.1 },
  { id: 'p6', from: 'zone_d',   to: 'zone_e', capacity: 180, lengthKm: 0.7 },
  { id: 'p7', from: 'zone_f',   to: 'zone_g', capacity: 150, lengthKm: 0.6 },
];

const ALERT_THRESHOLDS = { critical: 20, warning: 35 };
const HISTORY_LENGTH = 120;

// Scenario events — water-system stressors. Each event affects one or more
// nodes for a duration of ticks (1 tick ≈ 5s). They drive realistic shortages
// rather than letting the system idle in the green zone.
const SCENARIO_KINDS = [
  // Demand surge — e.g. morning shower wave, irrigation, factory shift
  { kind: 'demand_surge',  weight: 4, minDur: 8,  maxDur: 24, magnitude: [0.6, 1.4] },
  // Supply interruption — upstream pipe maintenance, pump trip
  { kind: 'supply_drop',   weight: 3, minDur: 12, maxDur: 40, magnitude: [0.4, 0.9] },
  // Pipe burst / leak — heavy out-flow with no consumption
  { kind: 'leak',          weight: 2, minDur: 16, maxDur: 50, magnitude: [0.5, 1.2] },
  // Refill — tanker / emergency top-up
  { kind: 'refill',        weight: 1, minDur: 5,  maxDur: 15, magnitude: [0.8, 1.6] },
];

// Build state from NODE_CONFIG so adding nodes Just Works
const state = {
  levels:  Object.fromEntries(Object.values(NODE_CONFIG).map(n => [n.id, n.baseLevel])),
  history: Object.fromEntries(Object.values(NODE_CONFIG).map(n => [n.id, []])),
  alerts: [],
  alertIdCounter: 1,
  // Active scenario events: { nodeId, kind, ticksRemaining, magnitude }
  events: [],
  // Tick counter — used to throttle scenario spawning
  tickCount: 0,
  // Tracks how many consecutive ticks each node has been critical, used to
  // fire the tanker-request alert once a threshold is crossed.
  criticalStreak: Object.fromEntries(Object.values(NODE_CONFIG).map(n => [n.id, 0])),
  // Outstanding tanker-request alert IDs so we don't duplicate them
  tankerRequested: new Set(),
};

function dailyDemandFactor(nodeId, hour) {
  const cfg = NODE_CONFIG[nodeId];
  if (cfg.type === 'supplier') return 1.0;

  const peaks = cfg.peakHours;
  let factor = 0;
  for (const peak of peaks) {
    const dist = Math.abs(((hour - peak + 12) % 24) - 12);
    factor += Math.max(0, 1 - dist / 2.5);
  }
  const nightDip = hour >= 1 && hour <= 5 ? -0.15 : 0;
  return 1 + Math.min(factor * 0.4, 0.6) + nightDip;
}

function gaussianNoise(stddev) {
  let u = 0, v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v) * stddev;
}

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

// ── Scenario engine ─────────────────────────────────────────────
function maybeSpawnEvent() {
  // ~1 in 12 ticks (≈ once a minute) try to roll a new event
  if (Math.random() > 1 / 12) return;
  // Cap active events
  if (state.events.length >= 3) return;

  const totalWeight = SCENARIO_KINDS.reduce((s, k) => s + k.weight, 0);
  let pick = Math.random() * totalWeight;
  let chosen = SCENARIO_KINDS[0];
  for (const k of SCENARIO_KINDS) { pick -= k.weight; if (pick <= 0) { chosen = k; break; } }

  // Pick a random node — supplier-side events happen less often
  const ids = Object.keys(NODE_CONFIG);
  const nodeId = ids[Math.floor(Math.random() * ids.length)];

  // Don't pile events on same node
  if (state.events.some(e => e.nodeId === nodeId)) return;

  const dur = chosen.minDur + Math.floor(Math.random() * (chosen.maxDur - chosen.minDur));
  const mag = chosen.magnitude[0] + Math.random() * (chosen.magnitude[1] - chosen.magnitude[0]);

  state.events.push({ nodeId, kind: chosen.kind, ticksRemaining: dur, magnitude: mag });
}

function eventEffect(nodeId) {
  // Returns { drift, flowMul } modifiers from any active events on this node
  let drift = 0;
  let flowMul = 1.0;
  for (const ev of state.events) {
    if (ev.nodeId !== nodeId) continue;
    switch (ev.kind) {
      case 'demand_surge':  drift -= ev.magnitude * 1.2; flowMul += ev.magnitude * 0.5; break;
      case 'supply_drop':   drift -= ev.magnitude * 0.9; flowMul -= ev.magnitude * 0.4; break;
      case 'leak':          drift -= ev.magnitude * 1.5; flowMul += ev.magnitude * 0.3; break;
      case 'refill':        drift += ev.magnitude * 2.0; flowMul -= ev.magnitude * 0.2; break;
    }
  }
  return { drift, flowMul: Math.max(0.2, flowMul) };
}

function tickEvents() {
  state.events = state.events.filter(e => {
    e.ticksRemaining -= 1;
    return e.ticksRemaining > 0;
  });
}

// `forcedTs` (optional, ms) lets prewarm() backfill realistic past timestamps
// so the chart's X axis shows readings spaced over time instead of a flat
// cluster at "now".
function tick(forcedTs) {
  const ts = forcedTs ?? Date.now();
  const now = new Date(ts);
  const hour = now.getHours() + now.getMinutes() / 60;

  state.tickCount += 1;
  maybeSpawnEvent();

  const snapshot = {};

  for (const [id, cfg] of Object.entries(NODE_CONFIG)) {
    const demand = dailyDemandFactor(id, hour);
    const ev = eventEffect(id);

    // Base drift mechanics:
    //  - Supplier: naturally refills from upstream main (+ve drift), but
    //    weak recovery (≈0.15/tick) so a sustained event can still drain it.
    //  - Consumers: pull from supplier based on demand. When supplier is
    //    healthy, they get refilled (positive trickle). When supplier itself
    //    is low, refill is throttled → cascading shortage.
    //  - A soft auto-correction kicks in only below 25% (operators respond).
    const supplierHealth = state.levels.supplier / 100; // 0..1
    let drift;
    if (cfg.type === 'supplier') {
      const refill = 0.55;                                    // base inflow
      const recover = state.levels[id] < 25 ? 0.4 : 0;        // operator nudge
      drift = gaussianNoise(0.4) + refill + recover;
    } else {
      const consume = demand * 0.45;                          // outflow
      // Refill from supplier — proportional to supplier health
      const inflow  = 0.55 * supplierHealth;
      const recover = state.levels[id] < 25 ? 0.3 : 0;
      drift = gaussianNoise(0.6) + inflow - consume + recover;
    }

    // Event-driven drift (the stressor — overrides normal balance)
    drift += ev.drift;

    state.levels[id] = clamp(state.levels[id] + drift, 2, 98);

    const level = state.levels[id];
    const volume = (level / 100) * cfg.capacity;
    const depth = (level / 100) * cfg.maxDepth;
    const flowOut = cfg.type === 'consumer'
      ? clamp(demand * 120 * ev.flowMul + gaussianNoise(15), 0, 500)
      : clamp(200 * ev.flowMul + gaussianNoise(25), 0, 600);
    const flowIn = cfg.type === 'supplier'
      ? clamp(250 * Math.max(0.1, 2 - ev.flowMul) + gaussianNoise(20), 0, 500)
      : clamp(flowOut * (0.85 + Math.random() * 0.3) + gaussianNoise(12), 0, 500);

    const status = level < ALERT_THRESHOLDS.critical ? 'critical'
      : level < ALERT_THRESHOLDS.warning ? 'warning'
      : 'normal';

    const reading = {
      id,
      name: cfg.name,
      type: cfg.type,
      capacity: cfg.capacity,
      timestamp: ts,
      level: parseFloat(level.toFixed(1)),
      depth: parseFloat(depth.toFixed(2)),
      volume: parseFloat(volume.toFixed(0)),
      flow_in: parseFloat(flowIn.toFixed(1)),
      flow_out: parseFloat(flowOut.toFixed(1)),
      status,
    };

    const hist = state.history[id];
    hist.push(reading);
    if (hist.length > HISTORY_LENGTH) hist.shift();

    snapshot[id] = reading;
    updateAlerts(reading, cfg);
  }

  tickEvents();

  return {
    type: 'update',
    nodes: snapshot,
    pipes: getPipeFlows(snapshot),
    alerts: state.alerts.slice(-50),
    events: state.events.map(e => ({ ...e })),
    timestamp: ts,
  };
}

function getPipeFlows(snapshot) {
  return PIPES.map(pipe => ({
    ...pipe,
    flow: parseFloat((
      (snapshot[pipe.from].flow_out * 0.4 + snapshot[pipe.to].flow_in * 0.6) / 2
    ).toFixed(1)),
    active: snapshot[pipe.from].status !== 'offline' && snapshot[pipe.to].status !== 'offline',
  }));
}

const EVENT_LABEL = {
  demand_surge: 'demand surge',
  supply_drop:  'supply interruption',
  leak:         'suspected leak',
  refill:       'emergency refill',
};

function eventContext(nodeId) {
  const ev = state.events.find(e => e.nodeId === nodeId);
  return ev ? EVENT_LABEL[ev.kind] : null;
}

// Number of consecutive critical ticks before we dispatch a tanker request.
// At 5s/tick this is ≈ 25s of sustained critical level.
const TANKER_TRIGGER_TICKS = 5;

function updateAlerts(reading, cfg) {
  const existingIdx = state.alerts.findIndex(
    a => a.nodeId === reading.id && a.kind === 'level' && !a.resolved
  );
  const ctx = eventContext(reading.id);

  // ── Critical-streak tracking → tanker request ──
  if (reading.status === 'critical') {
    state.criticalStreak[reading.id] = (state.criticalStreak[reading.id] || 0) + 1;

    if (
      state.criticalStreak[reading.id] >= TANKER_TRIGGER_TICKS &&
      !state.tankerRequested.has(reading.id)
    ) {
      const cause = ctx ? ` (cause: ${ctx})` : '';
      const tankerId = state.alertIdCounter++;
      state.alerts.push({
        id: tankerId,
        nodeId: reading.id,
        nodeName: cfg.name,
        severity: 'critical',
        kind: 'tanker_request',
        message: `Extra water supply requested — dispatch tanker to ${cfg.name}${cause}`,
        level: reading.level,
        depth: reading.depth,
        volume: reading.volume,
        timestamp: reading.timestamp,
        resolved: false,
      });
      state.tankerRequested.add(reading.id);
    }
  } else {
    state.criticalStreak[reading.id] = 0;
    // Resolve outstanding tanker request when node recovers
    if (state.tankerRequested.has(reading.id) && reading.status === 'normal') {
      const tIdx = state.alerts.findIndex(
        a => a.nodeId === reading.id && a.kind === 'tanker_request' && !a.resolved
      );
      if (tIdx !== -1) {
        state.alerts[tIdx].resolved = true;
        state.alerts[tIdx].resolvedAt = reading.timestamp;
        state.alerts[tIdx].message =
          `Tanker delivery confirmed — ${cfg.name} restored`;
      }
      state.tankerRequested.delete(reading.id);
    }
  }

  // ── Regular level alerts ──
  if (reading.status === 'critical' || reading.status === 'warning') {
    if (existingIdx === -1) {
      const prefix = reading.status === 'critical' ? 'Critical' : 'Warning';
      const cause = ctx ? ` — ${ctx} detected` : '';
      state.alerts.push({
        id: state.alertIdCounter++,
        nodeId: reading.id,
        nodeName: cfg.name,
        severity: reading.status,
        kind: 'level',
        message: `${prefix}: ${cfg.name} tank at ${reading.level}%${cause}`,
        level: reading.level,
        depth: reading.depth,
        volume: reading.volume,
        timestamp: reading.timestamp,
        resolved: false,
      });
    } else {
      state.alerts[existingIdx].level = reading.level;
      state.alerts[existingIdx].severity = reading.status;
    }
  } else if (existingIdx !== -1) {
    state.alerts[existingIdx].resolved = true;
    state.alerts[existingIdx].resolvedAt = reading.timestamp;
  }
}

function getHistory(nodeId, count = 60) {
  const hist = state.history[nodeId] || [];
  return hist.slice(-count);
}

function getAllHistory() {
  const result = {};
  for (const id of Object.keys(NODE_CONFIG)) {
    result[id] = getHistory(id);
  }
  return result;
}

function getNodes() {
  const snapshot = {};
  for (const [id, cfg] of Object.entries(NODE_CONFIG)) {
    const last = state.history[id].at(-1);
    snapshot[id] = last ? { ...last, ...cfg } : { ...cfg, level: state.levels[id] };
  }
  return snapshot;
}

function getNodeConfig() {
  return NODE_CONFIG;
}

function getPipes() {
  return PIPES;
}

// Backfill `ticks` historical readings spaced 5 seconds apart so the chart
// has a believable 10 min of past data on first connect.
const TICK_INTERVAL_MS = 5000;
function prewarm(ticks = 60) {
  const startTs = Date.now() - ticks * TICK_INTERVAL_MS;
  for (let i = 0; i < ticks; i++) {
    tick(startTs + i * TICK_INTERVAL_MS);
  }
}

function getAlerts() {
  return state.alerts.slice(-50);
}

module.exports = { tick, getHistory, getAllHistory, getNodes, getNodeConfig, getPipes, getAlerts, prewarm };
