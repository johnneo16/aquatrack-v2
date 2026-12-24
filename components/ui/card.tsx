import { cn } from '@/lib/utils';

export function Card({ className, ...props }: React.ComponentProps<'section'>) {
  return <section className={cn('min-w-0 rounded-xl border bg-card p-5', className)} {...props} />;
}

export function CardHeader({ title, note, action }: { title: string; note: string; action?: React.ReactNode }) {
  return (
    <header className="mb-3 flex items-start justify-between gap-4">
      <div>
        <h2 className="text-[17px]/6 font-medium">{title}</h2>
        <p className="text-sm text-muted-foreground">{note}</p>
      </div>
      {action}
    </header>
  );
}
