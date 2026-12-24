export function Figure({ label, value, note }: { label: string; value: string; note: React.ReactNode }) {
  return (
    <div className="bg-card px-5 py-4">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="text-[28px]/9 font-medium">{value}</dd>
      <dd className="text-sm text-faint">{note}</dd>
    </div>
  );
}
