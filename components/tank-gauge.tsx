import { kl, percent } from '@/lib/format';
import type { Tank } from '@/lib/types';

const TOP = 16, HEIGHT = 224;

// The tank against its depth staff, marked every quarter metre.
export function TankGauge({ tank }: { tank: Tank }) {
  const marks = Array.from({ length: Math.floor(tank.maxDepth * 4 + 0.001) + 1 }, (_, i) => i);
  return (
    <svg
      viewBox="0 0 180 260"
      role="img"
      aria-label={`${percent(tank.level)} full, ${tank.depth.toFixed(2)} of ${tank.maxDepth} metres, ${kl(tank.volume)} of ${tank.capacity} kL`}
      className="w-[180px] text-sm"
    >
      <rect x={12} y={TOP} width={108} height={HEIGHT} className="fill-card stroke-outline stroke-[1.5]" />
      <rect
        x={13} y={TOP + 1} width={106} height={HEIGHT - 2}
        className="origin-bottom fill-water transition-transform duration-600 [transform-box:fill-box] motion-reduce:transition-none"
        style={{ transform: `scaleY(${tank.level / 100})` }}
      />
      {marks.map(i => {
        const y = TOP + HEIGHT - (i / 4 / tank.maxDepth) * HEIGHT;
        return (
          <g key={i}>
            <path d={`M126 ${y}h${i % 4 === 0 ? 14 : i % 2 === 0 ? 10 : 6}`} className="stroke-faint" />
            {i % 4 === 0 && <text x={146} y={y + 5} className="fill-faint">{i / 4} m</text>}
          </g>
        );
      })}
      {/* Outlined, to read over water and an empty tank alike */}
      <g textAnchor="middle" className="stroke-card stroke-3" style={{ paintOrder: 'stroke' }} strokeLinejoin="round">
        <text x={66} y={TOP + 36} className="text-[28px] font-medium">{percent(tank.level)}</text>
        <text x={66} y={TOP + 58}>{tank.depth.toFixed(2)} m</text>
      </g>
    </svg>
  );
}
