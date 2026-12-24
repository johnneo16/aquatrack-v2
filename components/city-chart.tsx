'use client';

import { useEffect, useRef, useState } from 'react';
import { clockTime, rate } from '@/lib/format';
import type { Reading, SiteState } from '@/lib/types';

const TOP = 12, AXIS = 28, LEFT = 32, RIGHT = 8;

// Flow from the city over the past 24 hours.
export function CityChart({ readings, state }: { readings: Reading[]; state: SiteState }) {
  const box = useRef<HTMLDivElement>(null);
  const [{ width, height }, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setSize(entry.contentRect));
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);

  const { clock, citySupply: { rate: now, normal, since } } = state;
  const from = clock - 1440;
  const points = [...readings.filter(r => r.at >= from).map(r => [r.at, r.inflow]), [clock, now]];
  const max = points.some(p => p[1] > normal + 0.5) ? 25 : normal;
  const bottom = height - AXIS;
  const x = (at: number) => LEFT + ((at - from) / 1440) * (width - LEFT - RIGHT);
  const y = (v: number) => bottom - (v / max) * (bottom - TOP);
  const line = points.map(([at, v], i) => `${i ? 'L' : 'M'}${x(at).toFixed(1)} ${y(v).toFixed(1)}`).join('');
  const step = width > 480 ? 180 : 360;
  const hours: number[] = [];
  for (let h = Math.ceil(from / step) * step; h <= clock; h += step) if (x(h) > LEFT + 16 && x(h) < width - 24) hours.push(h);
  const flip = since !== null && x(since) > width - 120;

  return (
    <div ref={box} className="relative min-h-[260px] flex-1">
      {width > 0 && (
        <svg
          width={width} height={height} className="absolute inset-0 text-[13px]" fill="none"
          role="img" aria-label={`Flow from the city over the past 24 hours, now ${rate(now)}${since === null ? '' : `, reduced since ${clockTime(since)}`}`}
        >
          {[0, max / 2, max].map(v => (
            <g key={v}>
              <line x1={LEFT} x2={width - RIGHT} y1={y(v)} y2={y(v)} className="stroke-border" />
              <text x={LEFT - 8} y={y(v) + 5} textAnchor="end" className="fill-faint">{v}</text>
            </g>
          ))}
          {hours.map(h => <text key={h} x={x(h)} y={height - 6} textAnchor="middle" className="fill-faint">{clockTime(h)}</text>)}
          <path d={`${line}L${x(clock)} ${bottom}L${x(points[0][0])} ${bottom}Z`} className="fill-water/15" />
          <path d={line} strokeWidth={2} strokeLinejoin="round" className="stroke-water" />
          {since !== null && since > from && (
            <>
              <line x1={x(since)} x2={x(since)} y1={TOP} y2={bottom} strokeDasharray="3 4" className="stroke-destructive" />
              <text x={x(since) + (flip ? -8 : 8)} y={bottom - 12} textAnchor={flip ? 'end' : 'start'} className="fill-destructive text-sm">Cut at {clockTime(since)}</text>
            </>
          )}
        </svg>
      )}
    </div>
  );
}
