export type EventKind = 'blockage' | 'surge' | 'leak' | 'supply_cut';
export type Status = 'normal' | 'warning' | 'critical';

export type TankSpec = {
  id: string;
  name: string;
  type: 'supply' | 'building';
  capacity: number;   // kL
  maxDepth: number;   // m
  dailyUse: number;   // kL
  inlet: number;
};

export type Pipe = { from: string; to: string; capacity: number };

// A pump or valve on the pipe that feeds a tank
export type MachineSpec = { id: string; kind: 'pump' | 'valve'; feeds: string; place: string };
export type Machine = MachineSpec & { flow: number; capacity: number; problem: string | null };

// Volumes in kL, rates in kL/h, `at` in minutes since midnight of day 0
export type Reading = { at: number; level: number; volume: number; inflow: number; use: number };

export type Tank = Reading & Pick<TankSpec, 'id' | 'name' | 'type' | 'capacity' | 'maxDepth'> & {
  depth: number;
  leak: number;
  status: Status;
  dryInMinutes: number | null;             // null when it lasts the next 24 hours
  cause: string | null;
  forecast: number[];                      // level, one point every `forecastStep` minutes
  forecastWithoutTanker: number[] | null;  // only while a tanker is on its way
};

export type Tanker = { id: number; nodeId: string; volume: number; sentAt: number; arrivesAt: number };

export type Update = {
  at: number;
  kind: 'warning' | 'critical' | 'tanker' | 'cancelled' | 'delivered' | 'resolved';
  text: string;
};

export type Incident = {
  id: number;
  nodeId: string;
  nodeName: string;
  severity: 'warning' | 'critical';
  openedAt: number;
  resolvedAt: number | null;
  ranDry: boolean;
  updates: Update[];
};

// Extra water asked of the city
export type ExtraRequest = {
  id: number;
  amount: number;            // kL
  received: number;          // kL, measured at V0
  sentAt: number;
  date: string;
  startsAt: number | null;   // null until the city accepts
  closedAt: number | null;
  updates: { at: number; text: string }[];
};

// Measured since the first of the month
export type MonthTotals = { city: number; used: Record<string, number>; tankers: number };

export type RequestResult =
  | { ok: true; request: ExtraRequest }
  | { ok: false; code: 'invalid' | 'conflict'; error: string };

export type SiteState = {
  clock: number;
  forecastStep: number;
  nodes: Record<string, Tank>;
  pipes: (Pipe & { flow: number; open: number })[];
  machines: Machine[];
  // `since` is when the city cut the supply, and `lastsHours` how long the main
  // supply holds out at normal use. Both are null when nothing is wrong.
  citySupply: { rate: number; normal: number; open: number; since: number | null; lastsHours: number | null };
  requests: ExtraRequest[];
  today: string;       // 'YYYY-MM-DD'
  dailyUse: number;    // kL, the whole site on an average day
  month: MonthTotals;
  tankers: Tanker[];
  incidents: Incident[];
};

export type TankerResult =
  | { ok: true; tanker?: Tanker }
  | { ok: false; code: 'not_found' | 'conflict'; error: string };

// What the browser receives. `run` changes when the server restarts, and
// `readings` holds only what the browser has not seen.
export type Snapshot = { run: string; state: SiteState; readings: Record<string, Reading[]> };
