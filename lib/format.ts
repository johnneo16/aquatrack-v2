import type { SiteState, Tank } from './types';

export function clockTime(minutes: number) {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

export function duration(minutes: number) {
  const m = Math.max(0, Math.round(minutes / 5) * 5);
  if (m < 5) return 'under 5 min';
  const h = Math.floor(m / 60);
  return [h && `${h} h`, m % 60 && `${m % 60} min`].filter(Boolean).join(' ');
}

export const kl = (value: number) => `${value.toFixed(1)} kL`;
export const rate = (value: number) => `${value.toFixed(1)} kL/h`;
export const percent = (value: number) => `${Math.round(value)}%`;

export const isDry = (tank: Tank) => tank.volume < 0.05;

// Least time left first, then lowest level.
export const rankByRisk = (nodes: SiteState['nodes']) =>
  Object.values(nodes).sort((a, b) => {
    const left = (t: Tank) => t.dryInMinutes ?? Number.MAX_VALUE;
    return left(a) - left(b) || a.level - b.level;
  });

export function drySentence(tank: Tank) {
  if (isDry(tank)) return `${tank.name} is dry`;
  if (tank.dryInMinutes === null) return `${tank.name} has enough for the next 24 hours`;
  return `${tank.name} runs dry in ${duration(tank.dryInMinutes)}`;
}

export const tankerFor = (tank: Tank, state: SiteState) => state.tankers.find(t => t.nodeId === tank.id);

export function situation(tank: Tank, state: SiteState) {
  const tanker = tankerFor(tank, state);
  if (tanker) return `Tanker with ${tanker.volume} kL reaches ${tank.name} at ${clockTime(tanker.arrivesAt)}`;
  return tank.cause ?? `Filling at ${rate(tank.inflow)}, using ${rate(tank.use)}`;
}
