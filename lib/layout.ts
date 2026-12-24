// Where each building stands on the site drawing, in drawing units.
export type Layout = Record<string, number>;

export const HOME: Layout = {
  'tower-a': 330, 'tower-b': 446, 'tower-c': 562, 'tower-d': 678, 'tower-e': 790, 'tower-f': 900, clubhouse: 1016,
};
export const MIN_X = 276, MAX_X = 1062;
const GAP = 104;

export const clampX = (x: number) => Math.max(MIN_X, Math.min(MAX_X, x));
const order = (layout: Layout) => Object.keys(layout).sort((a, b) => layout[a] - layout[b]);

// Keeps the order of the buildings and pushes neighbours apart so none overlap.
export function spaced(layout: Layout): Layout {
  const out = { ...layout };
  const ids = order(layout);
  ids.forEach((id, i) => { out[id] = Math.max(out[id], i ? out[ids[i - 1]] + GAP : MIN_X); });
  ids.reverse().forEach((id, i) => { out[id] = Math.min(out[id], i ? out[ids[i - 1]] - GAP : MAX_X); });
  return out;
}

export function swapped(layout: Layout, id: string, step: 1 | -1): Layout {
  const ids = order(layout);
  const other = ids[ids.indexOf(id) + step];
  return other ? { ...layout, [id]: layout[other], [other]: layout[id] } : layout;
}

export const isMoved = (layout: Layout) => Object.keys(HOME).some(id => Math.abs(layout[id] - HOME[id]) > 1);

// Ignores anything missing or malformed.
export function parseLayout(saved: string | null): Layout {
  try {
    const value = JSON.parse(saved ?? '{}');
    return spaced(Object.fromEntries(Object.entries(HOME).map(([id, x]) => [id, Number.isFinite(value?.[id]) ? clampX(value[id]) : x])));
  } catch {
    return HOME;
  }
}
