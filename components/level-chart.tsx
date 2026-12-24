'use client';

import { useEffect, useRef, useState } from 'react';
import { clockTime, percent } from '@/lib/format';
import type { Reading, SiteState, Tank } from '@/lib/types';
import { cn } from '@/lib/utils';

// Level over time: solid for readings, dashed for the forecast. Scrub with a
// pointer, a finger or the arrow keys. The scrubbing is adapted from "Line
// Chart" by kuratlielia on 21st.dev.

const TOP = 12, AXIS = 28, LEFT = 44, RIGHT = 8;
type Point = [at: number, level: number];

function valueAt(points: Point[], at: number) {
  const i = points.findIndex(p => p[0] >= at);
  if (i === -1) return points[points.length - 1][1];
  if (i === 0) return points[0][1];
  const [a, b] = [points[i - 1], points[i]];
  return a[1] + ((b[1] - a[1]) * (at - a[0])) / (b[0] - a[0] || 1);
}

type Props = { tank: Tank; readings: Reading[]; state: SiteState; back?: number; ahead?: number; className?: string };

export function LevelChart({ tank, readings, state, back = 6, ahead = 12, className }: Props) {
  const plot = useRef<HTMLDivElement>(null);
  const [{ width, height }, setSize] = useState({ width: 0, height: 0 });
  const [scrub, setScrub] = useState<number | null>(null); // minutes from now, so the crosshair keeps its place

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setSize(entry.contentRect));
    observer.observe(plot.current!);
    return () => observer.disconnect();
  }, []);

  const now = state.clock, from = now - back * 60, to = now + ahead * 60;
  const past: Point[] = [
    ...readings.filter(r => r.at >= from && r.at < now).map((r): Point => [r.at, r.level]),
    [now, tank.level],
  ];
  const project = (levels: number[]) => levels.map((v, i): Point => [now + i * state.forecastStep, v]).filter(p => p[0] <= to);
  const future = project(tank.forecast);
  const without = tank.forecastWithoutTanker && project(tank.forecastWithoutTanker);
  const dryAt = tank.dryInMinutes === null ? null : now + tank.dryInMinutes;

  const bottom = height - AXIS;
  const x = (at: number) => LEFT + ((at - from) / (to - from)) * (width - LEFT - RIGHT);
  const y = (level: number) => bottom - (level / 100) * (bottom - TOP);
  const line = (points: Point[]) => points.map(([at, v], i) => `${i ? 'L' : 'M'}${x(at).toFixed(1)} ${y(v).toFixed(1)}`).join('');

  // Whole hours, thinned until the labels have room.
  const step = [1, 2, 3, 6, 12].find(s => ((width - LEFT) / (back + ahead)) * s > 60) ?? 12;
  const hours = [];
  for (let h = Math.ceil(from / 60 / step) * step; h * 60 <= to; h += step) {
    if (x(h * 60) > LEFT + 16 && x(h * 60) < width - 24) hours.push(h * 60);
  }

  const low = past[0][0] - now, high = to - now;
  const clamp = (minutes: number) => Math.max(low, Math.min(high, minutes));
  const at = now + clamp(scrub ?? 0);
  const value = valueAt(at <= now ? past : future, at);
  const when = `${clockTime(at)}${at > now ? ', forecast' : ''}`;

  const scrubTo = (event: React.PointerEvent) => {
    const box = plot.current!.getBoundingClientRect();
    const minutes = from + ((event.clientX - box.left - LEFT) / (width - LEFT - RIGHT)) * (to - from) - now;
    setScrub(clamp(minutes));
  };
  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape') return setScrub(null);
    const start = scrub ?? 0;
    const next = ({
      ArrowLeft: start - 15, ArrowDown: start - 15, ArrowRight: start + 15, ArrowUp: start + 15,
      PageDown: start - 120, PageUp: start + 120, Home: low, End: high,
    } as Record<string, number>)[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setScrub(clamp(next));
  };

  const flip = x(at) > width / 2;
  const dryFlip = dryAt !== null && x(dryAt) > width - 100;

  return (
    <div className={cn('relative min-h-[260px] flex-1', className)}>
      <div
        ref={plot}
        role="slider"
        tabIndex={0}
        aria-label={`${tank.name} level, ${back} hours back and ${ahead} hours ahead`}
        aria-orientation="horizontal"
        aria-valuemin={Math.round(low)}
        aria-valuemax={high}
        aria-valuenow={Math.round(at - now)}
        aria-valuetext={`${percent(value)} at ${when}`}
        className="absolute inset-0 cursor-crosshair touch-pan-y rounded"
        onPointerDown={scrubTo}
        onPointerMove={e => (e.pointerType === 'mouse' || e.buttons > 0) && scrubTo(e)}
        onPointerLeave={() => setScrub(null)}
        onPointerCancel={() => setScrub(null)}
        onBlur={() => setScrub(null)}
        onKeyDown={onKeyDown}
      >
        {width > 0 && (
          <svg width={width} height={height} aria-hidden="true" className="block text-[13px]" fill="none" strokeWidth={2} strokeLinejoin="round">
            {[0, 50, 100].map(v => (
              <g key={v}>
                <line x1={LEFT} x2={width - RIGHT} y1={y(v)} y2={y(v)} strokeWidth={1} className="stroke-border" />
                <text x={LEFT - 8} y={y(v) + 5} textAnchor="end" className="fill-faint">{v}%</text>
              </g>
            ))}
            {hours.map(h => <text key={h} x={x(h)} y={height - 6} textAnchor="middle" className="fill-faint">{clockTime(h)}</text>)}

            <path d={`${line(past)}L${x(now)} ${bottom}L${x(past[0][0])} ${bottom}Z`} className="fill-water/15" />
            {without && <path d={line(without)} strokeDasharray="1 5" strokeLinecap="round" className="stroke-faint" />}
            <path d={line(past)} className="stroke-water" />
            <path d={line(future)} strokeDasharray="6 5" className="stroke-water-deep" />

            <line x1={x(now)} x2={x(now)} y1={TOP} y2={bottom} strokeWidth={1} className="stroke-outline" />
            <text x={x(now) + 6} y={TOP + 11} className="fill-muted-foreground">Now</text>

            {dryAt !== null && dryAt <= to && (
              <g className="text-sm">
                <circle cx={x(dryAt)} cy={bottom} r={4} className="fill-destructive" />
                <text x={x(dryAt) + (dryFlip ? -8 : 8)} y={bottom - 12} textAnchor={dryFlip ? 'end' : 'start'} className="fill-destructive">
                  Dry at {clockTime(dryAt)}
                </text>
              </g>
            )}
            {scrub !== null && (
              <>
                <line x1={x(at)} x2={x(at)} y1={TOP} y2={bottom} strokeWidth={1} className="stroke-faint" />
                <circle cx={x(at)} cy={y(value)} r={4} className="fill-card stroke-foreground" />
              </>
            )}
          </svg>
        )}
        {scrub !== null && (
          <div
            aria-hidden="true"
            className={cn('pointer-events-none absolute rounded-lg bg-muted px-3 py-1 text-sm whitespace-nowrap ring-1 ring-border', flip && '-translate-x-full')}
            style={{ left: x(at) + (flip ? -12 : 12), top: Math.max(0, Math.min(bottom - 56, y(value) - 24)) }}
          >
            <div className="text-muted-foreground">{when}</div>
            <div className="font-medium">{percent(value)}</div>
          </div>
        )}
      </div>
    </div>
  );
}
