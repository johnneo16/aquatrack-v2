import { createDemo, type Simulator } from './simulator';
import type { RequestResult, Snapshot, TankerResult } from './types';

// One site per server process, shared by everyone who is connected.
// One simulated minute passes every second.
const TICK_MS = 1000;

export function createSite(sim: Simulator, run = crypto.randomUUID()) {
  const listeners = new Set<() => void>();
  const publish = () => listeners.forEach(listener => listener());
  const change = <T extends TankerResult | RequestResult>(result: T) => {
    if (result.ok) publish();
    return result;
  };

  return {
    // Pass the `cursor` of the last snapshot received to get only newer readings.
    snapshot(cursor?: string | null): Snapshot {
      const state = sim.getState();
      const [seenRun, seenClock] = (cursor ?? '').split('@');
      const since = seenRun === run && /^\d+$/.test(seenClock ?? '') ? Number(seenClock) : undefined;
      return { run, state, readings: sim.getHistory(since) };
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    tick() {
      sim.tick();
      publish();
    },
    sendTanker: (id: string) => change(sim.sendTanker(id)),
    requestExtra: (amount: unknown) => change(sim.requestExtra(amount)),
    cancelTanker: (id: string) => change(sim.cancelTanker(id)),
  };
}

export type Site = ReturnType<typeof createSite>;

export const cursorOf = ({ run, state }: Snapshot) => `${run}@${state.clock}`;

// Kept on globalThis because Next.js bundles pages and routes separately, and
// reloads modules during development.
const store = globalThis as typeof globalThis & { aquatrack?: Site };

export function getSite() {
  if (!store.aquatrack) {
    const site = createSite(createDemo());
    setInterval(site.tick, TICK_MS).unref();
    store.aquatrack = site;
  }
  return store.aquatrack;
}
