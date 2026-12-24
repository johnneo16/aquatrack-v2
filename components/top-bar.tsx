'use client';

import { useSyncExternalStore } from 'react';
import { clockTime } from '@/lib/format';
import { useSite } from './site-provider';
import { Segmented } from './ui/segmented';

type Theme = 'dark' | 'light';

// The theme lives on <html>, where the inline script in the layout set it.
function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributeFilter: ['data-theme'] });
  return () => observer.disconnect();
}

function setTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem('theme', theme);
  } catch { /* storage is off */ }
}

export function TopBar() {
  const { state, live } = useSite();
  const theme = useSyncExternalStore<Theme>(subscribe, () => document.documentElement.dataset.theme as Theme, () => 'dark');
  return (
    <div className="mb-6 flex items-center justify-between gap-4 text-sm">
      <p className={live ? 'text-faint' : 'text-destructive'}>
        {live
          ? `Site time ${clockTime(state.clock)}, simulated, one minute each second`
          : 'Connection lost, trying again. Readings are out of date'}
      </p>
      <Segmented
        label="Theme"
        value={theme}
        onChange={setTheme}
        options={[{ value: 'dark', label: 'Dark' }, { value: 'light', label: 'Light' }]}
      />
    </div>
  );
}
