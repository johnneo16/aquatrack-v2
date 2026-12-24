'use client';

import { motion } from 'motion/react';
import { useId } from 'react';

type Props<T extends string> = {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
};

// A radio group that looks like one control, so arrow keys work as they should.
export function Segmented<T extends string>({ label, value, options, onChange }: Props<T>) {
  const id = useId();
  return (
    <fieldset className="flex shrink-0 self-start rounded-lg md:self-auto bg-muted p-0.5 text-sm">
      <legend className="sr-only">{label}</legend>
      {options.map(option => (
        <label
          key={option.value}
          className="relative cursor-pointer rounded-md px-3 py-2 text-muted-foreground has-checked:text-foreground has-focus-visible:outline-2 has-focus-visible:outline-ring md:py-1"
        >
          <input
            type="radio"
            name={id}
            value={option.value}
            checked={option.value === value}
            onChange={() => onChange(option.value)}
            className="absolute inset-0 cursor-pointer opacity-0"
          />
          {option.value === value && (
            <motion.span
              layoutId={id}
              transition={{ type: 'spring', duration: 0.25, bounce: 0 }}
              className="absolute inset-0 bg-card ring-1 ring-border"
              style={{ borderRadius: 6 }}
            />
          )}
          <span className="relative">{option.label}</span>
        </label>
      ))}
    </fieldset>
  );
}
