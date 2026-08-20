import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { Badge, Card, CardBody, CardHeader, CardTitle, buttonClasses } from '@dheergayush/ui';
import type { PublicDoctorDetail, Review } from '@dheergayush/client-ts';

import { ApiError, NetworkError, serverApi } from '@/lib/api';
import { APP_TIME_ZONE } from '@/i18n/request';
import { ORGANISATION, absolute, jsonLd } from '@/lib/site';

export const dynamic = 'force-dynamic';

async function loadDoctor(
  doctorId: string,
): Promise<PublicDoctorDetail | null | 'unreachable'> {
  try {
    return await serverApi().getPublicDoctor({ doctorId }, { init: { cache: 'no-store' } });
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    if (error instanceof NetworkError) return 'unreachable';
    throw error;
  }
}

/**
 * A separate endpoint, fetched in parallel with the profile.
 *
 * Both calls happen on the server, so both land in the HTML a crawler sees — the SEO
 * reason for server-rendering this page is untouched by the split.
 *
 * A failure here returns an empty list rather than propagating. The reviews are the
 * least important thing on the page; a doctor's registration number, fee and next
 * available slot are what a patient came for, and losing all of it because the reviews
 * query failed would be the wrong trade.
 */
async function loadReviews(doctorId: string): Promise<Review[]> {
  try {
    const result = await serverApi().listDoctorReviews(
      { doctorId, limit: 5 },
      { init: { cache: 'no-store' } },
    );

    return result.data;
  } catch {
    return [];
  }
}

export default async function DoctorProfilePage({
  params,
}: {
  params: Promise<{ doctorId: string }>;
}): Promise<React.ReactElement> {
  const t = await getTranslations('doctorProfile');
  const { doctorId } = await params;
  const [detail, reviews] = await Promise.all([loadDoctor(doctorId), loadReviews(doctorId)]);

  if (detail === 'unreachable') {
    return (
      <main id="main" className="dg-shell-narrow py-14">
        <h1 className="font-display text-3xl text-dg-ink-900">{t('unreachableHeading')}</h1>
        <p role="alert" className="mt-3 text-sm text-dg-text-muted" data-testid="doctor-unreachable">
          {t('unreachable')}
        </p>
        <Link href="/doctors" className={`${buttonClasses({ variant: 'secondary' })} mt-6 inline-flex`}>
          {t('backToDoctors')}
        </Link>
      </main>
    );
  }

  if (!detail) notFound();

  const { doctor, nextSlots } = detail;
  const status = doctor.presence ?? 'offline';

  /*
    Structured data (phase 10, task 18).

    `Physician` rather than `Person`: it is the type search engines use to show
    specialisation, and it accepts the registration number that the Telemedicine
    Practice Guidelines already require to be on the page anyway.

    **No `aggregateRating` when there are no reviews.** An `aggregateRating` with a
    `reviewCount` of zero is invalid markup, and a rating of 0/5 on a doctor who has
    simply not been reviewed yet is worse than no rating at all.
  */
  const structuredData = jsonLd({
    '@context': 'https://schema.org',
    '@type': 'Physician',
    name: doctor.name,
    url: absolute(`/doctors/${doctor.id}`),
    medicalSpecialty: doctor.specialisations,
    ...(doctor.bio ? { description: doctor.bio } : {}),
    identifier: {
      '@type': 'PropertyValue',
      name: 'AYUSH registration number',
      value: doctor.registrationNumber,
    },
    ...(doctor.qualifications.length > 0
      ? {
          hasCredential: doctor.qualifications.map((qualification) => ({
            '@type': 'EducationalOccupationalCredential',
            name: qualification,
          })),
        }
      : {}),
    ...(doctor.rating.count > 0
      ? {
          aggregateRating: {
            '@type': 'AggregateRating',
            ratingValue: doctor.rating.average,
            reviewCount: doctor.rating.count,
            bestRating: 5,
          },
        }
      : {}),
    memberOf: { '@type': 'Organization', name: ORGANISATION.legalName, url: ORGANISATION.url },
    availableService: {
      '@type': 'MedicalTherapy',
      name: 'Ayurvedic video consultation',
    },
  });

  return (
    <main id="main" className="dg-shell-narrow py-14">
      <script type={structuredData.type} dangerouslySetInnerHTML={structuredData.html} />

      <div className="flex flex-wrap items-start justify-between gap-5">
        <div className="flex items-start gap-5">
          {/* The same monogram the search results use, so a practitioner is recognisable
              between the two screens. Portraits are not collected yet. */}
          <span
            aria-hidden="true"
            className="font-display inline-flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-dg-tulsi-50 text-2xl text-dg-tulsi-800"
          >
            {doctor.name.replace(/^Dr\.?\s+/i, '').charAt(0)}
          </span>

          <div>
            <h1
              className="font-display text-[clamp(1.875rem,3.5vw,2.75rem)] leading-tight text-dg-ink-900"
              data-testid="doctor-name"
            >
              {doctor.name}
            </h1>
            <p className="mt-2 text-xs uppercase tracking-[0.14em] text-dg-copper-700">
              {doctor.specialisations.join(' · ')}
            </p>
            <p className="mt-2 text-sm text-dg-text-muted">
              {t('years', { count: doctor.experienceYears })}
            </p>
          </div>
        </div>

        <span data-testid="doctor-presence" data-presence={status}>
          <Badge tone={status === 'available' ? 'success' : status === 'busy' ? 'warning' : 'neutral'}>
            {t(`presence.${status}`)}
          </Badge>
        </span>
      </div>

      {/*
        The AYUSH registration number, in front of the patient before any consultation
        is possible. Telemedicine Practice Guidelines 2020 — this is not a detail that
        belongs behind a "more information" disclosure.
      */}
      <Card className="mt-8">
        <CardHeader>
          <CardTitle as="h2">{t('registrationHeading')}</CardTitle>
        </CardHeader>
        <CardBody>
          <dl className="grid gap-3 sm:grid-cols-2">
            <Fact
              label={t('registrationNumber')}
              value={doctor.registrationNumber}
              testId="registration-number"
            />
            <Fact label={t('council')} value={doctor.registrationCouncil} testId="council" />
            <Fact
              label={t('qualifications')}
              value={doctor.qualifications.join(', ') || '—'}
              testId="qualifications"
            />
            <Fact
              label={t('fee')}
              value={`₹${(doctor.consultationFee / 100).toFixed(0)}`}
              testId="doctor-fee"
            />
          </dl>
        </CardBody>
      </Card>

      {doctor.bio ? <p className="mt-6 text-dg-text">{doctor.bio}</p> : null}

      <div className="mt-8">
        {/*
          A link, not a button that fetches. Booking needs a session, and the middleware
          bounces a signed-out visitor to /login and back — which is why the `next`
          round trip in `safeNextPath` has to be right.
        */}
        <Link
          href={`/book/${doctor.id}`}
          className={buttonClasses({ variant: 'primary' })}
          data-testid="book-consultation"
        >
          {t('book')}
        </Link>
      </div>

      <Card className="mt-8">
        <CardHeader>
          <CardTitle as="h2">{t('slotsHeading')}</CardTitle>
        </CardHeader>
        <CardBody>
          {nextSlots.length === 0 ? (
            <p className="text-sm text-dg-text-muted" data-testid="slots-empty">
              {t('slotsEmpty')}
            </p>
          ) : (
            <ul className="flex flex-wrap gap-2" data-testid="slots-list">
              {nextSlots.map((slot) => (
                <li
                  key={slot.startsAt}
                  className="rounded-md border border-dg-border px-3 py-2 text-sm text-dg-text"
                >
                  {formatSlot(slot.startsAt, slot.endsAt)}
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>

      <Card className="mt-8">
        <CardHeader>
          <CardTitle as="h2">{t('reviewsHeading')}</CardTitle>
          <p className="text-sm text-dg-text-muted" data-testid="rating">
            {doctor.rating.count > 0
              ? t('ratingSummary', { average: doctor.rating.average, count: doctor.rating.count })
              : t('ratingNone')}
          </p>
        </CardHeader>
        <CardBody>
          {reviews.length === 0 ? (
            /*
              A real empty state, not a blank panel. A doctor with no reviews yet is a
              normal thing for a patient to encounter, and "no reviews" read as an
              error or an outage is worse than saying nothing at all.
            */
            <p className="text-sm text-dg-text-muted" data-testid="reviews-empty">
              {t('reviewsEmpty')}
            </p>
          ) : (
            <ul className="flex flex-col gap-4" data-testid="reviews-list">
              {reviews.map((review) => (
                <li key={review.id} className="border-b border-dg-border-subtle pb-3 last:border-0">
                  <p className="text-sm font-medium text-dg-text">
                    {review.patientName ?? t('anonymousPatient')} · {review.rating}/5
                  </p>
                  {review.text ? (
                    <p className="mt-1 text-sm text-dg-text-muted">{review.text}</p>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>
    </main>
  );
}

function Fact({
  label,
  value,
  testId,
}: {
  label: string;
  value: string;
  testId: string;
}): React.ReactElement {
  return (
    <div>
      <dt className="text-sm text-dg-text-muted">{label}</dt>
      <dd className="mt-1 text-dg-text" data-testid={testId}>
        {value}
      </dd>
    </div>
  );
}

/**
 * Slots are absolute instants on the wire and wall-clock times to a patient.
 *
 * The timezone is pinned to `Asia/Kolkata` rather than the browser's: a patient in
 * Dubai booking a Kochi doctor needs the doctor's hours, and "3pm" meaning two
 * different things on two devices is how a consultation gets missed.
 */
function formatSlot(startsAt: string, endsAt: string): string {
  const format = new Intl.DateTimeFormat('en-IN', {
    timeZone: APP_TIME_ZONE,
    weekday: 'short',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });

  const start = format.format(new Date(startsAt));
  const end = new Intl.DateTimeFormat('en-IN', {
    timeZone: APP_TIME_ZONE,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(new Date(endsAt));

  return `${start} – ${end}`;
}
