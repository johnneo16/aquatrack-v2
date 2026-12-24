export function PageHead({ title, note, action }: { title: string; note: string; action?: React.ReactNode }) {
  return (
    <header className="mb-6 flex flex-col gap-4 md:flex-row md:items-end md:justify-between md:gap-6">
      <div>
        <h1 className="text-[28px]/[34px] font-medium tracking-[-.01em] text-balance md:text-[34px]/10">{title}</h1>
        <p className="mt-1 text-muted-foreground">{note}</p>
      </div>
      {action}
    </header>
  );
}
