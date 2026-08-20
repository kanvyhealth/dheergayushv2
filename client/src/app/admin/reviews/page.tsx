import Link from 'next/link';
import { Badge, Table } from '@dheergayush/ui';
import type { Review, ReviewStatus } from '@dheergayush/client-ts';

import { withFreshSession } from '@/lib/session';
import { stamp } from '../format';
import { Moderate } from './moderate';

export const dynamic = 'force-dynamic';

export default async function AdminReviewsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}): Promise<React.ReactElement> {
  const params = await searchParams;
  // Pending by default: this is a queue, and the queue is what somebody came here for.
  const status = (params.status ?? 'pending') as ReviewStatus;

  const result = await withFreshSession((api) =>
    api.adminListReviews({ status, limit: 50 }, { init: { cache: 'no-store' } }),
  );

  return (
    <main id="main" className="dg-shell py-10">
      <h1 className="font-display text-3xl text-dg-text">Review moderation</h1>
      <p className="mt-2 max-w-2xl text-sm text-dg-text-muted">
        Nothing a patient writes is visible until it is approved here, and approving or
        rejecting recomputes the doctor&rsquo;s rating from the whole approved set. A
        review that turns out to be wrong can be rejected later and the stars come back
        out.
      </p>

      <nav aria-label="Filter" className="mt-4 flex gap-2 text-sm">
        {(['pending', 'approved', 'rejected'] as const).map((value) => (
          <Link
            key={value}
            href={`/admin/reviews?status=${value}`}
            aria-current={status === value ? 'page' : undefined}
            data-testid={`filter-reviews-${value}`}
            className={
              status === value
                ? 'rounded-full border border-dg-border-strong bg-dg-surface-sunken px-3 py-1 text-dg-text'
                : 'rounded-full border border-dg-border-subtle px-3 py-1 text-dg-text-muted hover:text-dg-text'
            }
          >
            {value}
          </Link>
        ))}
      </nav>

      <div className="mt-8">
        <Table<Review>
          caption="Reviews awaiting moderation, oldest first"
          captionHidden
          rowKey={(row) => row.id}
          rows={result.data}
          emptyMessage="Nothing waiting."
          columns={[
            {
              key: 'submitted',
              header: 'Submitted',
              render: (row) => <span className="whitespace-nowrap">{stamp(row.createdAt)}</span>,
            },
            {
              key: 'rating',
              header: 'Rating',
              align: 'end',
              render: (row) => (
                <span data-testid={`review-rating-${row.id}`}>{row.rating}/5</span>
              ),
            },
            {
              key: 'text',
              header: 'What they wrote',
              render: (row) => (
                <p className="max-w-md whitespace-pre-wrap" data-testid={`review-text-${row.id}`}>
                  {row.text ?? <span className="text-dg-text-muted">Rating only.</span>}
                </p>
              ),
            },
            {
              key: 'patient',
              header: 'Patient',
              render: (row) => row.patientName ?? <span className="text-dg-text-muted">—</span>,
            },
            {
              key: 'status',
              header: 'Status',
              render: (row) => (
                <span data-testid={`review-status-${row.id}`}>
                  <Badge
                    tone={
                      row.status === 'approved'
                        ? 'success'
                        : row.status === 'rejected'
                          ? 'danger'
                          : 'neutral'
                    }
                  >
                    {row.status}
                  </Badge>
                </span>
              ),
            },
            {
              key: 'action',
              header: 'Decision',
              // Offered on settled rows too, not only pending ones. A review approved in
              // error has to be withdrawable, and withdrawing it has to take its stars
              // back out of the average — which is why `moderate` recomputes the rating
              // unconditionally rather than only on approval.
              render: (row) => <Moderate reviewId={row.id} />,
            },
          ]}
        />
      </div>
    </main>
  );
}
