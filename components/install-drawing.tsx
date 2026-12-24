import { MachineSymbol } from './machine-symbols';

const WINDOWS = [270, 304, 338, 372].flatMap(y => [130, 164, 238, 272].map(x => ({ x, y })));
// In the order of the parts list
const TAGS = [[148, 196], [390, 348], [40, 120], [256, 439]];
const part = 'fill-muted stroke-foreground stroke-[1.5]';

// One building cut open, with each part where it is fitted.
export function InstallDrawing() {
  return (
    <svg
      viewBox="0 0 440 540"
      role="img"
      aria-label="Where each part goes: the level sensor on the tank floor, the flow meter on the inlet pipe, the controller box beside the tank and the gateway on the ground floor"
      className="size-full max-h-[540px] border-b lg:border-r lg:border-b-0"
      fill="none"
      strokeLinejoin="round"
    >
      <rect x={-400} y={470} width={1240} height={400} className="fill-earth" />
      <path d="M-400 470H840" className="stroke-outline" />
      <rect x={110} y={250} width={200} height={220} className="fill-wall stroke-outline" />
      {WINDOWS.map(({ x, y }) => <rect key={`${x},${y}`} x={x} y={y} width={18} height={18} className="fill-window" />)}
      <path d="M140 250v-18M280 250v-18" className="stroke-outline" />

      <rect x={120} y={92} width={180} height={140} className="fill-card stroke-outline stroke-[1.5]" />
      <rect x={121} y={146} width={178} height={85} className="fill-water" />
      <path d="M-400 512H350V74H270V104" strokeWidth={10} className="stroke-window" />
      <path d="M-400 512H350V74H270V104" strokeWidth={4} className="stroke-water" />

      <path d="M170 212V80H84V130" className="stroke-foreground stroke-[1.5]" />
      <path d="M338 348H324V60H96V130" strokeDasharray="2 3" className="stroke-foreground" />
      <rect x={164} y={206} width={12} height={22} rx={3} className="fill-foreground" />
      <rect x={338} y={330} width={24} height={36} rx={3} className={part} />
      <rect x={62} y={130} width={44} height={56} rx={4} className={part} />
      <rect x={184} y={426} width={52} height={26} rx={4} className={part} />
      <path d="M226 426v-16" className="stroke-foreground stroke-[1.5]" />

      <g className="text-[13px]">
        <g transform="translate(64 512)"><MachineSymbol kind="pump" className="fill-card stroke-foreground" /></g>
        <text x={64} y={494} textAnchor="middle" className="fill-muted-foreground">Pump</text>
        <g transform="translate(350 420)"><MachineSymbol kind="valve" className="fill-card stroke-foreground" /></g>
        <text x={366} y={424.5} className="fill-muted-foreground">Valve</text>
      </g>

      {TAGS.map(([x, y], i) => (
        <g key={i} className="text-[13px]">
          <circle cx={x} cy={y} r={12} className="fill-background stroke-foreground" />
          <text x={x} y={y + 4.5} textAnchor="middle">{i + 1}</text>
        </g>
      ))}
    </svg>
  );
}
