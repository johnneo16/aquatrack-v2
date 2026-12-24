import { FIRST_CHECK, machineName } from '@/lib/machines';
import { rate } from '@/lib/format';
import type { Machine, SiteState } from '@/lib/types';
import { cn } from '@/lib/utils';

type Props = {
  state: SiteState;
  machine: string | null;
  onMachine: (id: string) => void;
  tank: string;
  onTank: (id: string) => void;
};

// What an engineer should go to, where it is and what to look at first. A
// working machine picked on the drawing is listed too.
export function JobsList({ state, machine, onMachine, tank, onTank }: Props) {
  const broken = state.machines.filter(m => m.problem);
  const leaking = Object.values(state.nodes).filter(t => t.leak > 0);
  const picked = state.machines.find(m => m.id === machine && !m.problem);
  const count = broken.length + leaking.length;

  return (
    <div className="border-t px-3 py-4">
      <h2 className="px-2 text-[17px]/6 font-medium">{count ? `${count} to fix` : 'Every pump and valve is working'}</h2>
      <ul className="mt-1">
        {broken.map(m => (
          <Job key={m.id} name={machineName(m)} place={m.place} text={m.problem!} check={FIRST_CHECK[m.kind]} bad pressed={m.id === machine} onClick={() => onMachine(m.id)} />
        ))}
        {leaking.map(t => (
          <Job
            key={t.id} name={`${t.name} tank`} place={`Roof, ${t.name}`} text={`Leaking about ${rate(t.leak)}`} check={FIRST_CHECK.leak} bad
            pressed={machine === null && t.id === tank} onClick={() => onTank(t.id)}
          />
        ))}
        {picked && <Job name={machineName(picked)} place={picked.place} text={working(picked)} pressed onClick={() => onMachine(picked.id)} />}
      </ul>
    </div>
  );
}

const working = (m: Machine) => (m.flow < 0.05 ? 'Working, no water needed now' : `Working, ${m.flow.toFixed(1)} of ${rate(m.capacity)}`);

type JobProps = { name: string; place: string; text: string; check?: string; bad?: boolean; pressed: boolean; onClick: () => void };

function Job({ name, place, text, check, bad, pressed, onClick }: JobProps) {
  return (
    <li>
      <button
        type="button"
        aria-pressed={pressed}
        onClick={onClick}
        className="grid w-full gap-x-6 rounded-lg px-2 py-2 text-left hover:bg-muted aria-pressed:bg-muted md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]"
      >
        <span>
          <span className="block font-medium">{name}</span>
          <span className="block text-sm text-muted-foreground">{place}</span>
        </span>
        <span>
          <span className={cn('block', bad && 'text-destructive')}>{text}</span>
          {check && <span className="block text-sm text-muted-foreground">{check}</span>}
        </span>
      </button>
    </li>
  );
}
