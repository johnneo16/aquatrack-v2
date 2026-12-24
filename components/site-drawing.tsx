'use client';

import { animate, motion, motionValue, useAnimationFrame, useReducedMotion, useTransform, type MotionValue } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { percent, rate } from '@/lib/format';
import { clampX, HOME, isMoved, parseLayout, spaced, swapped, type Layout } from '@/lib/layout';
import { machineName } from '@/lib/machines';
import type { Machine, SiteState, Tank } from '@/lib/types';
import { cn } from '@/lib/utils';
import { MachineSymbol } from './machine-symbols';
import { Button } from './ui/button';

// The site as a section drawing: rooftop tanks on their buildings, the main
// supply, pumps and pipes below ground. Buildings slide along the ground and
// their pipes follow.

const WIDTH = 1120, GROUND = 372, STORE = 'site-layout';
const TANK_W = 76, TANK_H = 54;
const HEIGHTS: Record<string, number> = {
  'tower-a': 170, 'tower-b': 150, 'tower-c': 110, 'tower-d': 140, 'tower-e': 100, 'tower-f': 125, clubhouse: 40,
};
// Depth of each pipe below ground, chosen so that no two share a run.
const LANES: Record<string, number> = {
  'tower-a': 0, 'tower-b': 1, 'tower-d': 2, 'tower-f': 3, 'tower-c': 0, 'tower-e': 0, clubhouse: 0,
};
const depthOf = (id: string) => GROUND + 30 + LANES[id] * 24;
const CITY_DEPTH = GROUND + 64;
const IDS = Object.keys(HOME);
type Positions = Record<string, MotionValue<number>>;

const water = 'fill-water origin-bottom [transform-box:fill-box] transition-transform duration-600 motion-reduce:transition-none';
const shell = 'fill-card stroke-outline stroke-[1.5] group-aria-pressed:stroke-foreground group-aria-pressed:stroke-2 group-focus-visible:stroke-ring group-focus-visible:stroke-3';
const levelColour = { normal: 'fill-muted-foreground', warning: 'fill-warning', critical: 'fill-destructive' };

type Props = {
  state: SiteState;
  selected: string | null;
  onSelect: (id: string) => void;
  machine: string | null;
  onMachine: (id: string) => void;
};

export function SiteDrawing({ state, selected, onSelect, machine, onMachine }: Props) {
  // Motion values, so dragging redraws the building and its pipes without
  // rendering React on every pointer move.
  const [xs] = useState<Positions>(() => Object.fromEntries(IDS.map(id => [id, motionValue(HOME[id])])));
  const [front, setFront] = useState<string | null>(null);
  const [moved, setMoved] = useState(false);
  const reduced = useReducedMotion();
  const view = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);

  const layout = (): Layout => Object.fromEntries(IDS.map(id => [id, xs[id].get()]));

  function settle(target: Layout) {
    for (const id of IDS) {
      if (reduced) xs[id].jump(target[id]);
      else animate(xs[id], target[id], { type: 'spring', duration: 0.35, bounce: 0 });
    }
    setMoved(isMoved(target));
    try {
      if (isMoved(target)) localStorage.setItem(STORE, JSON.stringify(target));
      else localStorage.removeItem(STORE);
    } catch { /* storage is off */ }
  }

  useEffect(() => {
    let saved: Layout = HOME;
    try {
      saved = parseLayout(localStorage.getItem(STORE));
    } catch { /* storage is off */ }
    for (const id of IDS) xs[id].jump(saved[id]);
    setMoved(isMoved(saved));
    // On a phone the drawing scrolls sideways: open it on the tank at risk.
    center(svg.current!.querySelector('[aria-pressed=true]'));
  }, [xs]);

  // Bring a machine picked from the list into view.
  useEffect(() => {
    if (machine) center(svg.current!.querySelector(`[data-machine=${machine}]`));
  }, [machine]);

  function center(target: Element | null) {
    if (!target) return;
    const item = target.getBoundingClientRect();
    const box = view.current!.getBoundingClientRect();
    view.current!.scrollLeft += item.left + item.width / 2 - box.left - box.width / 2;
  }

  const toDrawing = (clientX: number) => {
    const box = svg.current!.getBoundingClientRect();
    return ((clientX - box.left) * WIDTH) / box.width;
  };

  const main = state.nodes.main;
  // The building last picked up is drawn over the others.
  const drawn = front ? [...IDS.filter(id => id !== front), front] : IDS;

  return (
    <>
      <div ref={view} className="overflow-x-auto">
        <svg
          ref={svg}
          viewBox={`0 44 ${WIDTH} 466`}
          role="group"
          aria-label="Tanks, pumps and valves on the site. Drag a building sideways to rearrange, or use the left and right arrow keys"
          className="block aspect-[1120/466] w-full min-w-[900px] text-base select-none lg:min-w-0"
          fill="none"
        >
          <rect y={GROUND} width={WIDTH} height={140} className="fill-earth" />
          <TankButton tank={main} selected={selected === 'main'} onClick={() => onSelect('main')} onSelect={onSelect}>
            <rect x={72} y={GROUND + 22} width={128} height={84} className={shell} />
            <rect x={73} y={GROUND + 23} width={126} height={82} className={water} style={{ transform: `scaleY(${main.level / 100})` }} />
            <text x={72} y={GROUND - 16} className="group-aria-pressed:font-semibold">{main.name}</text>
            <text x={72} y={GROUND + 126} className={cn('text-sm', levelColour[main.status])}>{Math.round(main.volume)} of {main.capacity} kL</text>
          </TankButton>

          <path d={`M0 ${CITY_DEPTH}H72`} strokeWidth={8} className="stroke-window" />
          {state.citySupply.rate >= 0.02 && <path d={`M0 ${CITY_DEPTH}H72`} strokeWidth={4} className="stroke-water" />}
          <text x={8} y={CITY_DEPTH - 18} className="fill-muted-foreground text-sm">City</text>
          {state.pipes.map(pipe => (
            <PipeRun key={pipe.to} pipe={pipe} from={xs[pipe.from]} to={xs[pipe.to]} still={reduced ?? false} />
          ))}
          <path d={`M0 ${GROUND}H${WIDTH}`} className="stroke-outline" />

          {drawn.map(id => (
            <Building
              key={id}
              tank={state.nodes[id]}
              x={xs[id]}
              selected={selected === id}
              toDrawing={toDrawing}
              onGrab={() => flushSync(() => setFront(id))}
              onDrop={() => settle(spaced(layout()))}
              onSwap={step => settle(swapped(spaced(layout()), id, step))}
              onSelect={onSelect}
            />
          ))}
          {/* After the buildings, so a dragged one never hides its valve */}
          {state.machines.map(m => (
            <MachineButton
              key={m.id}
              machine={m}
              x={m.kind === 'pump' ? 222 : m.feeds === 'main' ? 36 : xs[m.feeds]}
              y={m.kind === 'pump' ? depthOf(m.feeds) : m.feeds === 'main' ? CITY_DEPTH : GROUND - 16}
              selected={m.id === machine}
              onSelect={onMachine}
            />
          ))}
        </svg>
      </div>
      {moved && (
        <Button variant="link" size="inline" className="mx-5 mb-2 md:absolute md:right-5 md:bottom-2 md:m-0" onClick={() => settle(HOME)}>
          Reset layout
        </Button>
      )}
    </>
  );
}

type TankButtonProps = Omit<React.SVGProps<SVGGElement>, 'onSelect'> & { tank: Tank; selected: boolean; onSelect: (id: string) => void };

function TankButton({ tank, selected, onSelect, onKeyDown, className, ...props }: TankButtonProps) {
  return (
    <g
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      aria-label={`${tank.name}, ${percent(tank.level)} full`}
      className={cn('group cursor-pointer outline-none', className)}
      onKeyDown={event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onSelect(tank.id);
        }
        onKeyDown?.(event);
      }}
      {...props}
    />
  );
}

type BuildingProps = {
  tank: Tank;
  x: MotionValue<number>;
  selected: boolean;
  toDrawing: (clientX: number) => number;
  onGrab: () => void;
  onDrop: () => void;
  onSwap: (step: 1 | -1) => void;
  onSelect: (id: string) => void;
};

function Building({ tank, x, selected, toDrawing, onGrab, onDrop, onSwap, onSelect }: BuildingProps) {
  const grab = useRef<{ pointer: number; x: number; moved: boolean } | null>(null);
  const low = tank.id === 'clubhouse';
  const top = -HEIGHTS[tank.id];
  const width = low ? 96 : 80;
  const base = low ? top - 24 : top - 8;
  const columns = low ? [-38, -22, 14, 30] : [-31, -18, 10, 23];
  const rows: number[] = [];
  // The ground floor is left clear for the valve.
  for (let y = top + 10; y < -34; y += 16) rows.push(y);

  const drop = (event: React.PointerEvent) => {
    if (!grab.current) return;
    const { moved } = grab.current;
    grab.current = null;
    if (moved) onDrop();
    else if (event.type === 'pointerup') onSelect(tank.id);
  };

  return (
    <motion.g style={{ x }}>
      <TankButton
        tank={tank}
        selected={selected}
        onSelect={onSelect}
        transform={`translate(0 ${GROUND})`}
        className="cursor-grab active:cursor-grabbing md:touch-pan-y"
        onPointerDown={event => {
          if (event.button) return;
          // Bring it to the front first: moving the element would lose the capture.
          onGrab();
          x.stop();
          grab.current = { pointer: toDrawing(event.clientX), x: x.get(), moved: false };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={event => {
          if (!grab.current) return;
          const dx = toDrawing(event.clientX) - grab.current.pointer;
          if (!grab.current.moved && Math.abs(dx) < 4) return;
          grab.current.moved = true;
          x.set(clampX(grab.current.x + dx));
        }}
        onPointerUp={drop}
        onPointerCancel={drop}
        onKeyDown={event => {
          const step = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : null;
          if (!step) return;
          event.preventDefault();
          onSwap(step);
        }}
      >
        <g className="fill-wall stroke-outline">
          {low && <path d={`M${-width / 2 - 8} ${top}L0 ${top - 16}L${width / 2 + 8} ${top}Z`} />}
          <rect x={-width / 2} y={top} width={width} height={-top} />
        </g>
        <g className="fill-window">
          {rows.flatMap(y => columns.map(c => <rect key={`${c},${y}`} x={c} y={y} width={8} height={9} />))}
        </g>
        <path d={`M-26 ${base}v${low ? 14 : 8}M26 ${base}v${low ? 14 : 8}`} className="stroke-outline" />
        <path d={`M0 ${base}V0`} strokeWidth={8} className="stroke-window" />
        {tank.inflow >= 0.02 && <path d={`M0 ${base}V0`} strokeWidth={3} className="stroke-water" />}
        <rect x={-TANK_W / 2} y={base - TANK_H} width={TANK_W} height={TANK_H} className={shell} />
        <rect
          x={-TANK_W / 2 + 1} y={base - TANK_H + 1} width={TANK_W - 2} height={TANK_H - 2}
          className={water}
          style={{ transform: `scaleY(${tank.level / 100})` }}
        />
        {[1, 2, 3, 4].map(k => (
          <path key={k} d={`M${TANK_W / 2 - (k % 2 ? 6 : 10)} ${base - (TANK_H * k) / 5}H${TANK_W / 2}`} className="stroke-foreground/50" />
        ))}
        <text y={base - TANK_H - 28} textAnchor="middle" className="group-aria-pressed:font-semibold">{tank.name}</text>
        <text y={base - TANK_H - 9} textAnchor="middle" className={cn('text-sm', levelColour[tank.status])}>{percent(tank.level)}</text>
      </TankButton>
    </motion.g>
  );
}

type MachineButtonProps = { machine: Machine; x: MotionValue<number> | number; y: number; selected: boolean; onSelect: (id: string) => void };

function MachineButton({ machine, x, y, selected, onSelect }: MachineButtonProps) {
  const { id, kind, feeds, problem } = machine;
  // V0 sits on a level pipe with no room beside it, so its tag goes below.
  const below = feeds === 'main';
  return (
    <motion.g style={{ x, y }}>
      <g
        role="button"
        tabIndex={0}
        data-machine={id}
        aria-pressed={selected}
        aria-label={`${machineName(machine)}, ${machine.place}. ${problem ?? 'Working'}`}
        className="group cursor-pointer outline-none"
        onClick={() => onSelect(id)}
        onKeyDown={event => {
          if (event.key !== 'Enter' && event.key !== ' ') return;
          event.preventDefault();
          onSelect(id);
        }}
      >
        <rect
          x={below ? -16 : -13} y={-13} width={below ? 32 : 51} height={below ? 44 : 26} rx={4}
          className={cn(
            kind === 'pump' ? 'fill-earth' : below ? 'fill-transparent' : 'fill-wall',
            'group-hover:stroke-outline group-aria-pressed:stroke-foreground group-focus-visible:stroke-ring group-focus-visible:stroke-3',
          )}
        />
        {/* The pipe goes on behind the symbol */}
        {!below && (kind === 'pump' ? <path d="M-13 0H0" strokeWidth={4} className="stroke-water" /> : <path d="M0 -13V13" strokeWidth={4} className="stroke-water" />)}
        <g transform={below ? 'rotate(90)' : undefined}>
          <MachineSymbol kind={kind} className={problem ? 'fill-destructive stroke-card' : 'fill-card stroke-foreground'} />
        </g>
        <text x={below ? 0 : 14} y={below ? 27 : 5} textAnchor={below ? 'middle' : 'start'} className={cn('text-sm', problem ? 'fill-destructive font-semibold' : 'fill-muted-foreground')}>
          {id}
        </text>
      </g>
    </motion.g>
  );
}

type PipeRunProps = { pipe: SiteState['pipes'][number]; from?: MotionValue<number>; to: MotionValue<number>; still: boolean };

function PipeRun({ pipe, from, to, still }: PipeRunProps) {
  const depth = depthOf(pipe.to);
  // The main supply has no building, its pipes leave from the side of the tank.
  const d = useTransform(() => {
    const start = from ? `M${from.get()} ${GROUND}V${depth}` : `M200 ${depth}`;
    return `${start}H${to.get()}V${GROUND}`;
  });
  const flowing = pipe.flow >= 0.02;
  const dashes = useRef<SVGPathElement>(null);
  const offset = useRef(0);
  useAnimationFrame((_, delta) => {
    if (still || !flowing) return;
    offset.current = (offset.current - (pipe.flow * 6 * Math.min(delta, 100)) / 1000) % 160;
    dashes.current?.setAttribute('stroke-dashoffset', offset.current.toFixed(2));
  });

  return (
    <g strokeLinejoin="round">
      <motion.path d={d} strokeWidth={8} className={pipe.open < 1 ? 'stroke-destructive/55' : 'stroke-window'}>
        <title>{`${rate(pipe.flow)} of ${rate(pipe.capacity)}`}</title>
      </motion.path>
      {flowing && (
        <g className="pointer-events-none">
          <motion.path d={d} strokeWidth={1 + Math.min(4, pipe.flow / 2)} className="stroke-water" />
          <motion.path ref={dashes} d={d} strokeWidth={2} strokeDasharray="4 16" className="stroke-water-deep" />
        </g>
      )}
    </g>
  );
}
