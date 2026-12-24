type Props = { name: string; checked: boolean; onSelect: () => void; children: React.ReactNode };

// One option of a radio group, drawn as a tile.
export function Choice({ name, checked, onSelect, children }: Props) {
  return (
    <label className="group relative cursor-pointer rounded-lg bg-muted px-1 py-2.5 text-center transition-colors duration-150 has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring">
      <input type="radio" name={name} checked={checked} onChange={onSelect} className="absolute inset-0 cursor-pointer opacity-0" />
      {children}
    </label>
  );
}
