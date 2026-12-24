import Link from 'next/link';
import { Button } from '@/components/ui/button';

export default function NotFound() {
  return (
    <div className="grid justify-items-start gap-4">
      <h1 className="text-[34px]/10 font-medium tracking-[-.01em]">There is no such page</h1>
      <p className="text-muted-foreground">The tank may have been renamed, or the address mistyped</p>
      <Button asChild><Link href="/">Go to the overview</Link></Button>
    </div>
  );
}
