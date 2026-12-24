import type { Status } from '@/lib/types';
import { cn } from '@/lib/utils';

const colour: Record<Status, string> = { normal: '', warning: 'text-warning', critical: 'text-destructive' };

export function StatusText({ status, className, children }: { status: Status; className?: string; children: React.ReactNode }) {
  return <span className={cn(className, colour[status])}>{children}</span>;
}
