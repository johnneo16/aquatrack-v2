import type { MachineSpec } from '@/lib/types';

// Drawn around 0,0: a pump points the way the water goes, a valve is the usual bow tie.
export function MachineSymbol({ kind, className }: { kind: MachineSpec['kind']; className?: string }) {
  return kind === 'pump' ? (
    <g className={className} strokeWidth={1.5} strokeLinejoin="round">
      <circle r={10} />
      <path d="M-4 -7L9 0L-4 7Z" />
    </g>
  ) : (
    <path d="M-8 -9H8L-8 9H8Z" className={className} strokeWidth={1.5} strokeLinejoin="round" />
  );
}
