import type { Metadata } from 'next';
import { connection } from 'next/server';
import { BookingForm } from '@/components/booking-form';
import { PageHead } from '@/components/page-head';
import { PartsList } from '@/components/parts-list';
import { nextWeekdays } from '@/lib/setup';

export const metadata: Metadata = { title: 'Set up' };

export default async function Page() {
  await connection();
  return (
    <>
      <PageHead
        title="Set up AquaTrack at your site"
        note="Book a visit to measure your tanks and pipes, and check the signal on each roof"
      />
      <BookingForm days={nextWeekdays(new Date(), 10)} />
      <PartsList />
      <p className="mt-4 text-sm text-faint">
        A planning list, not a quote. Final parts depend on what the visit finds, and anything touching drinking water must be rated for it
      </p>
    </>
  );
}
