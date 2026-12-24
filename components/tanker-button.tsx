'use client';

import { useState } from 'react';
import { tankerFor } from '@/lib/format';
import type { Tank } from '@/lib/types';
import { useSite } from './site-provider';
import { Button } from './ui/button';

// Sends a tanker to a tank, or cancels the one on its way.
export function TankerButton({ tank }: { tank: Tank }) {
  const { state, live, announce } = useSite();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const coming = tankerFor(tank, state) !== undefined;

  async function toggle() {
    setBusy(true);
    setError('');
    try {
      const response = await fetch(`/api/tankers/${tank.id}`, { method: coming ? 'DELETE' : 'PUT' });
      if (response.ok) announce(coming ? `Tanker to ${tank.name} cancelled` : `Tanker sent to ${tank.name}`);
      else setError((await response.json()).error);
    } catch {
      setError('The site could not be reached, so nothing changed. Try again');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-2 md:items-end">
      <Button variant={coming || tank.status === 'normal' ? 'secondary' : 'default'} disabled={busy || !live} onClick={toggle}>
        {coming ? `Cancel tanker to ${tank.name}` : `Send a tanker to ${tank.name}`}
      </Button>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
