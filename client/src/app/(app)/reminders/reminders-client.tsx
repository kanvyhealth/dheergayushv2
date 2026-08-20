'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Badge, Button, Card, CardBody, CardHeader, CardTitle, Input, Select } from '@dheergayush/ui';
import { SERVER_EVENTS } from '@dheergayush/client-ts';
import type {
  AdherenceSummary,
  DoseLog,
  DoseStatus,
  MedicineReminder,
  Prescription,
  ReminderStatus,
} from '@dheergayush/client-ts';

import { formatClockTime, formatDate } from '@/lib/format';
import { useRealtimeEvent } from '@/lib/realtime';
import {
  createReminderAction,
  logDoseAction,
  pauseReminderAction,
  resumeReminderAction,
  stopReminderAction,
} from './actions';

/** How often to re-read when the socket is not connected. A minute, not three seconds. */
const POLL_MS = 60_000;

export function RemindersClient({
  reminders,
  doses,
  adherence,
  prescriptions,
}: {
  reminders: MedicineReminder[];
  doses: DoseLog[];
  adherence: AdherenceSummary;
  prescriptions: Prescription[];
}): React.ReactElement {
  const t = useTranslations('reminders');
  const router = useRouter();
  const [error, setError] = React.useState<string | null>(null);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  /*
    A dose arriving is a notification, and the bell already listens for exactly that. The
    socket is an optimisation over the poll below, never the only way this screen learns
    something — if it never connects, the page still works.
  */
  useRealtimeEvent(SERVER_EVENTS.NOTIFICATION_NEW, () => router.refresh());

  React.useEffect(() => {
    const timer = setInterval(() => router.refresh(), POLL_MS);
    return () => clearInterval(timer);
  }, [router]);

  /** Maps a failure code to our own copy — never `result.message`. */
  function messageFor(code: string): string {
    if (code === 'REMINDER_LIMIT_REACHED') return t('errors.limitReached');
    if (code === 'INVALID_TRANSITION') return t('errors.notYet');
    if (code === 'VALIDATION_FAILED') return t('errors.invalid');
    return t('errors.saveFailed');
  }

  async function act(
    id: string,
    call: () => Promise<{ ok: boolean; code?: string }>,
  ): Promise<void> {
    setBusyId(id);
    setError(null);
    try {
      const result = await call();
      if (!result.ok) {
        setError(messageFor(result.code ?? ''));
        return;
      }
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  const outstanding = doses.filter((dose) => dose.status === 'pending' || dose.status === 'missed');

  return (
    <>
      {error ? (
        <p
          role="alert"
          data-testid="reminders-error"
          data-code={error}
          className="mt-6 text-sm font-medium text-dg-danger"
        >
          {error}
        </p>
      ) : null}

      <AdherenceCard summary={adherence} />

      {/* ── Due now ──────────────────────────────────────────────────── */}
      <section className="mt-10">
        <h2 className="text-xs font-medium uppercase tracking-[0.18em] text-dg-ink-900">
          {t('dueToday.heading')}
        </h2>

        {outstanding.length === 0 ? (
          <p className="mt-4 text-sm text-dg-text-muted" data-testid="due-empty">
            {t('dueToday.empty')}
          </p>
        ) : (
          <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4" data-testid="due-list">
            {outstanding.map((dose) => (
              <li key={dose.id}>
                <Card
                  className="landing-card h-full shadow-none"
                  data-testid="dose-card"
                  data-dose-id={dose.id}
                  data-status={dose.status}
                >
                  <CardBody className="flex h-full flex-col p-5">
                    <div className="flex items-start justify-between gap-3">
                      <p className="font-display text-lg text-dg-ink-900">{dose.medicineName}</p>
                      <Badge tone={dose.status === 'missed' ? 'warning' : 'neutral'}>
                        {t(`dose.status.${dose.status}`)}
                      </Badge>
                    </div>

                    <p className="mt-2 text-sm text-dg-text-muted">
                      {t('dueToday.at', {
                        time: formatClockTime(dose.localTime),
                        date: formatDate(dose.dueAt, dose.timezone),
                      })}
                    </p>

                    <div className="mt-auto flex gap-3 pt-5">
                      <Button
                        size="sm"
                        loading={busyId === dose.id}
                        data-testid="dose-take"
                        onClick={() => void act(dose.id, () => logDoseAction(dose.id, 'taken'))}
                      >
                        {t('dueToday.take')}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        loading={busyId === dose.id}
                        data-testid="dose-skip"
                        onClick={() => void act(dose.id, () => logDoseAction(dose.id, 'skipped'))}
                      >
                        {t('dueToday.skip')}
                      </Button>
                    </div>
                  </CardBody>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* ── The reminders themselves ─────────────────────────────────── */}
      <section className="mt-12">
        <h2 className="text-xs font-medium uppercase tracking-[0.18em] text-dg-ink-900">
          {t('list.heading')}
        </h2>

        {reminders.length === 0 ? (
          <p className="mt-4 text-sm text-dg-text-muted" data-testid="reminders-empty">
            {t('empty')}
          </p>
        ) : (
          <ul className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4" data-testid="reminder-list">
            {reminders.map((reminder) => (
              <li key={reminder.id}>
                <ReminderCard
                  reminder={reminder}
                  busy={busyId === reminder.id}
                  onPause={() => void act(reminder.id, () => pauseReminderAction(reminder.id))}
                  onResume={() => void act(reminder.id, () => resumeReminderAction(reminder.id))}
                  onStop={() => void act(reminder.id, () => stopReminderAction(reminder.id))}
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      <NewReminderForm
        prescriptions={prescriptions}
        onDone={() => router.refresh()}
        onError={(code) => setError(messageFor(code))}
      />
    </>
  );
}

function AdherenceCard({ summary }: { summary: AdherenceSummary }): React.ReactElement {
  const t = useTranslations('reminders');

  // Nullable on the wire *and* optional, so both absences collapse to the same "not
  // enough yet" rather than one of them rendering as a blank percentage.
  const percent = summary.adherencePercent ?? null;

  return (
    <Card className="mt-8" data-testid="adherence-card">
      <CardBody className="flex flex-wrap items-center justify-between gap-6 p-6">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.18em] text-dg-ink-900">
            {t('adherence.heading')}
          </p>
          {/*
            Null is rendered as its own message rather than as 0%. A patient who set up
            their first reminder an hour ago has not failed anything, and a number that
            has been wrong once stops being read.
          */}
          <p className="font-display mt-3 text-4xl text-dg-tulsi-800" data-testid="adherence-percent">
            {percent === null ? t('adherence.noData') : t('adherence.percent', { value: percent })}
          </p>
        </div>

        <dl className="flex flex-wrap gap-x-8 gap-y-3 text-sm">
          <Stat label={t('adherence.taken')} value={summary.taken} testId="adherence-taken" />
          <Stat label={t('adherence.skipped')} value={summary.skipped} />
          <Stat label={t('adherence.missed')} value={summary.missed} />
          <Stat label={t('adherence.streak')} value={summary.streakDays} />
        </dl>
      </CardBody>
    </Card>
  );
}

function Stat({
  label,
  value,
  testId,
}: {
  label: string;
  value: number;
  testId?: string;
}): React.ReactElement {
  return (
    <div>
      <dt className="text-xs uppercase tracking-[0.12em] text-dg-text-muted">{label}</dt>
      <dd className="font-display mt-1 text-xl text-dg-ink-900" data-testid={testId}>
        {value}
      </dd>
    </div>
  );
}

function ReminderCard({
  reminder,
  busy,
  onPause,
  onResume,
  onStop,
}: {
  reminder: MedicineReminder;
  busy: boolean;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
}): React.ReactElement {
  const t = useTranslations('reminders');
  const finished = reminder.status === 'completed' || reminder.status === 'cancelled';

  return (
    <Card
      className="landing-card h-full rounded-sm shadow-none"
      data-testid="reminder-card"
      data-reminder-id={reminder.id}
      data-status={reminder.status}
    >
      <CardBody className="flex h-full flex-col p-5">
        <div className="flex items-start justify-between gap-3">
          <p className="font-display text-lg leading-snug text-dg-ink-900">
            {reminder.snapshot.medicineName}
          </p>
          <Badge tone={toneFor(reminder.status)}>{t(`list.status.${reminder.status}`)}</Badge>
        </div>

        {reminder.snapshot.dosage ? (
          <p className="mt-2 text-sm text-dg-text-muted">{reminder.snapshot.dosage}</p>
        ) : null}

        <p className="mt-3 text-sm text-dg-tulsi-800" data-testid="reminder-times">
          {reminder.times.map(formatClockTime).join(' · ')}
        </p>

        <p className="mt-1 text-xs text-dg-text-muted">
          {reminder.endsOn
            ? t('list.until', { date: formatDate(reminder.endsOn, reminder.timezone) })
            : t('list.noEnd')}
        </p>

        {/*
          A superseded prescription is surfaced, not acted on. The reminder is about a
          medicine, and stopping somebody's course because their Vaidya corrected a typo
          would be the wrong call to make on their behalf.
        */}
        {reminder.prescriptionSuperseded ? (
          <p
            className="mt-4 border-l-2 border-dg-copper-500 bg-dg-surface-sunken px-3 py-2 text-xs text-dg-text"
            data-testid="reminder-superseded"
          >
            {t('supersededBanner')}
          </p>
        ) : null}

        {!finished ? (
          <div className="mt-auto flex flex-wrap gap-3 pt-5">
            {reminder.status === 'active' ? (
              <Button size="sm" variant="ghost" loading={busy} data-testid="reminder-pause" onClick={onPause}>
                {t('list.pause')}
              </Button>
            ) : (
              <Button size="sm" variant="ghost" loading={busy} data-testid="reminder-resume" onClick={onResume}>
                {t('list.resume')}
              </Button>
            )}
            <Button
              size="sm"
              variant="dangerGhost"
              loading={busy}
              data-testid="reminder-stop"
              onClick={onStop}
            >
              {t('list.stop')}
            </Button>
          </div>
        ) : null}
      </CardBody>
    </Card>
  );
}

function toneFor(status: ReminderStatus): 'success' | 'warning' | 'neutral' {
  if (status === 'active') return 'success';
  if (status === 'paused') return 'warning';
  return 'neutral';
}

/**
 * Creating a reminder.
 *
 * The medicine picker lists the patient's prescribed medicines and **prefills nothing but
 * the name**: `dosage` and `timing` on a prescription are free text a Vaidya typed
 * ("twice daily after food"), so the times are the patient's to set. The Vaidya's own
 * words are shown beside the picker to transcribe from, rather than parsed — guessing at
 * "twice daily" is a natural-language problem with a clinical consequence when it is
 * wrong.
 */
function NewReminderForm({
  prescriptions,
  onDone,
  onError,
}: {
  prescriptions: Prescription[];
  onDone: () => void;
  onError: (code: string) => void;
}): React.ReactElement {
  const t = useTranslations('reminders');

  const options = React.useMemo(
    () =>
      prescriptions.flatMap((prescription) =>
        (prescription.medicines ?? []).map((medicine, index) => ({
          key: `${prescription.id}:${index}`,
          prescriptionId: prescription.id,
          medicineIndex: index,
          name: medicine.name,
          detail: [medicine.dosage, medicine.timing, medicine.anupana].filter(Boolean).join(' · '),
        })),
      ),
    [prescriptions],
  );

  const [choice, setChoice] = React.useState('');
  const [name, setName] = React.useState('');
  const [times, setTimes] = React.useState<string[]>(['09:00']);
  const [endsOn, setEndsOn] = React.useState('');
  const [pending, setPending] = React.useState(false);

  const selected = options.find((option) => option.key === choice);

  async function onSubmit(event: React.FormEvent): Promise<void> {
    event.preventDefault();

    const cleaned = times.filter(Boolean);
    if (cleaned.length === 0) {
      onError('VALIDATION_FAILED');
      return;
    }
    if (!selected && !name.trim()) {
      onError('VALIDATION_FAILED');
      return;
    }

    setPending(true);
    try {
      const result = await createReminderAction({
        ...(selected
          ? { prescriptionId: selected.prescriptionId, medicineIndex: selected.medicineIndex }
          : { medicineName: name.trim() }),
        times: cleaned,
        // Today in the patient's own reckoning; the server anchors the course to the
        // timezone on their profile.
        startsOn: new Date().toISOString().slice(0, 10),
        ...(endsOn ? { endsOn } : {}),
      });

      if (!result.ok) {
        onError(result.code);
        return;
      }

      setChoice('');
      setName('');
      setTimes(['09:00']);
      setEndsOn('');
      onDone();
    } finally {
      setPending(false);
    }
  }

  return (
    <Card className="mt-12" data-testid="reminder-form">
      <CardHeader>
        <CardTitle as="h2">{t('form.heading')}</CardTitle>
      </CardHeader>
      <CardBody>
        <form className="flex flex-col gap-5" onSubmit={onSubmit} noValidate>
          <Select
            label={t('form.medicine')}
            value={choice}
            data-testid="reminder-medicine"
            onChange={(event) => setChoice(event.target.value)}
          >
            <option value="">{t('form.standalone')}</option>
            {options.map((option) => (
              <option key={option.key} value={option.key}>
                {option.name}
              </option>
            ))}
          </Select>

          {selected ? (
            selected.detail ? (
              // The Vaidya's own words, to transcribe from. Never parsed into a schedule.
              <p className="text-sm text-dg-text-muted" data-testid="reminder-guidance">
                {t('form.asPrescribed', { detail: selected.detail })}
              </p>
            ) : null
          ) : (
            <Input
              label={t('form.medicineName')}
              value={name}
              required
              data-testid="reminder-name"
              onChange={(event) => setName(event.target.value)}
            />
          )}

          <fieldset className="flex flex-col gap-3">
            <legend className="text-sm font-medium text-dg-text">{t('form.timesLabel')}</legend>
            {times.map((time, index) => (
              <div key={index} className="flex items-end gap-3">
                <Input
                  label={t('form.timeAt', { n: index + 1 })}
                  labelHidden
                  type="time"
                  value={time}
                  required
                  data-testid="reminder-time"
                  onChange={(event) =>
                    setTimes((current) =>
                      current.map((value, i) => (i === index ? event.target.value : value)),
                    )
                  }
                />
                {times.length > 1 ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    data-testid="reminder-remove-time"
                    onClick={() => setTimes((current) => current.filter((_, i) => i !== index))}
                  >
                    {t('form.removeTime')}
                  </Button>
                ) : null}
              </div>
            ))}

            {times.length < 6 ? (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="w-fit"
                data-testid="reminder-add-time"
                onClick={() => setTimes((current) => [...current, '21:00'])}
              >
                {t('form.addTime')}
              </Button>
            ) : null}
          </fieldset>

          <Input
            label={t('form.endsOn')}
            description={t('form.endsOnHelp')}
            type="date"
            value={endsOn}
            data-testid="reminder-ends-on"
            onChange={(event) => setEndsOn(event.target.value)}
          />

          <Button type="submit" loading={pending} className="w-fit" data-testid="reminder-save">
            {t('form.submit')}
          </Button>
        </form>
      </CardBody>
    </Card>
  );
}
