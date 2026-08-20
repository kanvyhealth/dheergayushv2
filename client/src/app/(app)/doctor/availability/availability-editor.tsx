'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  CalendarDays,
  Clock,
  Copy,
  Globe,
  Lightbulb,
  MoreVertical,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import type { AvailabilityOverride, AvailabilitySlot, DoctorAvailability } from '@dheergayush/client-ts';

import { Mandala } from '@/components/landing/mandala';
import { setAvailabilityAction } from '../actions';

/** Monday first — the order most practitioners think in. */
const DAYS = [1, 2, 3, 4, 5, 6, 0] as const;

export function AvailabilityEditor({
  initial,
}: {
  initial: DoctorAvailability;
}): React.ReactElement {
  const t = useTranslations('availability');
  const router = useRouter();

  const [timezone] = React.useState(initial.timezone);
  const [week, setWeek] = React.useState<Record<number, AvailabilitySlot[]>>(() => seedWeek(initial));
  const [overrides, setOverrides] = React.useState<AvailabilityOverride[]>(() => seedOverrides(initial));
  const [pending, setPending] = React.useState(false);
  const [problems, setProblems] = React.useState<string[]>([]);
  const [saved, setSaved] = React.useState(false);
  const [menuDay, setMenuDay] = React.useState<number | null>(null);
  const [breaksOpen, setBreaksOpen] = React.useState(false);

  React.useEffect(() => {
    if (menuDay === null) return;

    const onClick = (event: MouseEvent): void => {
      const target = event.target as HTMLElement;
      if (!target.closest('[data-day-menu-root]')) setMenuDay(null);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [menuDay]);

  function mutateDay(day: number, next: AvailabilitySlot[]): void {
    setWeek((current) => ({ ...current, [day]: next }));
    setSaved(false);
  }

  function clearAllHours(): void {
    const cleared: Record<number, AvailabilitySlot[]> = {};
    for (const day of DAYS) cleared[day] = [];
    setWeek(cleared);
    setSaved(false);
  }

  function copyMondayToAll(): void {
    const template = (week[1] ?? []).map((slot) => ({ ...slot }));
    const next: Record<number, AvailabilitySlot[]> = {};
    for (const day of DAYS) next[day] = template.map((slot) => ({ ...slot }));
    setWeek(next);
    setSaved(false);
  }

  async function onSubmit(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setProblems([]);
    setSaved(false);
    setPending(true);

    try {
      const result = await setAvailabilityAction({
        timezone,
        weekly: DAYS.filter((day) => (week[day] ?? []).length > 0).map((day) => ({
          dayOfWeek: day,
          slots: week[day] ?? [],
        })),
        overrides,
      });

      if (!result.ok) {
        const details = result.details as { problems?: string[] } | undefined;
        setProblems(details?.problems ?? [t('errors.saveFailed')]);
        return;
      }

      setSaved(true);
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="dg-shell py-6 md:py-8" onSubmit={onSubmit} noValidate>
      <div className="flex flex-col gap-8 lg:flex-row lg:items-start">
        <aside className="relative w-full shrink-0 overflow-hidden lg:w-[18rem] xl:w-80">
          <div className="landing-card overflow-hidden border-dg-border-subtle shadow-sm">
            <div className="border-b border-dg-border-subtle px-5 py-6">
              <div className="flex items-start gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-dg-saffron-100 bg-dg-clay-50">
                  <CalendarDays
                    className="h-5 w-5 text-dg-saffron-600"
                    aria-hidden="true"
                    strokeWidth={1.5}
                  />
                </span>
                <div className="min-w-0">
                  <h1 className="font-display text-xl leading-tight text-dg-ink-900">
                    {t('heading')}
                  </h1>
                  <p className="mt-2 text-sm leading-relaxed text-dg-text-muted">
                    {t('intro', { timezone })}
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-6 px-5 py-6">
              <section>
                <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-dg-text-muted">
                  {t('scheduleSettings')}
                </h2>
                <div className="mt-3">
                  <label htmlFor="availability-timezone" className="mb-1.5 flex items-center gap-2 text-sm font-medium text-dg-ink-900">
                    <Globe className="h-4 w-4 text-dg-saffron-600" aria-hidden="true" strokeWidth={1.5} />
                    {t('timezoneField')}
                  </label>
                  <select
                    id="availability-timezone"
                    value={timezone}
                    disabled
                    data-testid="availability-timezone"
                    className="w-full appearance-none rounded-lg border border-dg-border-subtle bg-dg-surface-sunken px-3 py-2.5 text-sm text-dg-ink-900"
                  >
                    <option value={timezone}>{timezone}</option>
                  </select>
                </div>
              </section>

              <section>
                <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-dg-text-muted">
                  {t('quickActions')}
                </h2>
                <div className="mt-3 space-y-2">
                  <button
                    type="button"
                    data-testid="availability-copy-week"
                    onClick={copyMondayToAll}
                    className="flex w-full items-center gap-2 rounded-lg border border-dg-border-subtle bg-white px-3 py-2.5 text-sm font-medium text-dg-ink-900 transition hover:border-dg-saffron-200 hover:bg-dg-clay-50"
                  >
                    <Copy className="h-4 w-4 text-dg-saffron-600" aria-hidden="true" strokeWidth={1.5} />
                    {t('copyLastWeek')}
                  </button>
                  <button
                    type="button"
                    data-testid="availability-clear-all"
                    onClick={clearAllHours}
                    className="flex w-full items-center gap-2 rounded-lg border border-dg-danger/20 bg-white px-3 py-2.5 text-sm font-medium text-dg-danger transition hover:bg-dg-danger-subtle"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" strokeWidth={1.5} />
                    {t('clearAllHours')}
                  </button>
                </div>
              </section>

              <div className="flex items-start gap-3 rounded-lg border border-dg-saffron-100 bg-dg-saffron-50/60 px-3 py-3">
                <Lightbulb
                  className="mt-0.5 h-4 w-4 shrink-0 text-dg-saffron-600"
                  aria-hidden="true"
                  strokeWidth={1.5}
                />
                <p className="text-sm leading-relaxed text-dg-text-muted">{t('tip')}</p>
              </div>
            </div>
          </div>

          <Mandala
            className="landing-mandala pointer-events-none absolute -bottom-10 -left-10 hidden h-40 w-40 opacity-40 lg:block"
            petals={8}
            rings={2}
          />
        </aside>

        <div className="min-w-0 flex-1">
          <div className="landing-card overflow-hidden border-dg-border-subtle shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-dg-border-subtle px-4 py-4 md:px-6 md:py-5">
              <div>
                <h2 className="font-display text-lg text-dg-ink-900">{t('weeklySchedule')}</h2>
                <p className="mt-1 text-sm text-dg-text-muted">
                  {t('weeklyScheduleIntro', { timezone })}
                </p>
              </div>
              <button
                type="submit"
                disabled={pending}
                data-testid="availability-save"
                className="landing-solid-btn min-h-touch shrink-0 px-6 disabled:opacity-60"
              >
                <Save className="h-4 w-4" aria-hidden="true" strokeWidth={1.5} />
                {pending ? t('saving') : t('save')}
              </button>
            </div>

            <div className="divide-y divide-dg-border-subtle">
              {DAYS.map((day) => (
                <DayRow
                  key={day}
                  day={day}
                  slots={week[day] ?? []}
                  menuOpen={menuDay === day}
                  onToggleMenu={() => setMenuDay((current) => (current === day ? null : day))}
                  onClearDay={() => {
                    mutateDay(day, []);
                    setMenuDay(null);
                  }}
                  onChange={(next) => mutateDay(day, next)}
                />
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-dg-border-subtle bg-dg-saffron-50/50 px-4 py-4 md:px-6">
              <p className="text-sm text-dg-text-muted">{t('needBreak')}</p>
              <button
                type="button"
                data-testid="availability-manage-breaks"
                onClick={() => setBreaksOpen(true)}
                className="inline-flex items-center gap-2 rounded-lg border border-dg-border-subtle bg-white px-4 py-2 text-sm font-medium text-dg-ink-900 transition hover:border-dg-saffron-200 hover:bg-dg-clay-50"
              >
                <CalendarDays className="h-4 w-4 text-dg-saffron-600" aria-hidden="true" strokeWidth={1.5} />
                {t('manageBreaks')}
                {overrides.length > 0 ? (
                  <span className="rounded-full bg-dg-saffron-100 px-2 py-0.5 text-xs font-semibold text-dg-saffron-700">
                    {overrides.length}
                  </span>
                ) : null}
              </button>
            </div>
          </div>

          {problems.length > 0 ? (
            <ul
              role="alert"
              data-testid="availability-errors"
              className="mt-4 rounded-lg border border-dg-danger/30 bg-dg-danger-subtle px-4 py-3 text-sm font-medium text-dg-danger"
            >
              {problems.map((problem) => (
                <li key={problem}>{problem}</li>
              ))}
            </ul>
          ) : null}

          <p role="status" data-testid="availability-saved" className="mt-3 text-sm text-dg-success">
            {saved ? t('saved') : ''}
          </p>
        </div>
      </div>

      {breaksOpen ? (
        <BreaksPanel
          overrides={overrides}
          onChange={(next) => {
            setOverrides(next);
            setSaved(false);
          }}
          onClose={() => setBreaksOpen(false)}
        />
      ) : null}
    </form>
  );
}

function DayRow({
  day,
  slots,
  menuOpen,
  onToggleMenu,
  onClearDay,
  onChange,
}: {
  day: number;
  slots: AvailabilitySlot[];
  menuOpen: boolean;
  onToggleMenu: () => void;
  onClearDay: () => void;
  onChange: (next: AvailabilitySlot[]) => void;
}): React.ReactElement {
  const t = useTranslations('availability');
  const active = slots.length > 0;

  return (
    <div
      data-testid={`day-${day}`}
      className="grid gap-4 px-4 py-4 md:grid-cols-[11rem_minmax(0,1fr)_auto] md:items-start md:px-6 md:py-5"
    >
      <div className="flex items-center gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-dg-saffron-50 text-dg-saffron-600">
          <CalendarDays className="h-4 w-4" aria-hidden="true" strokeWidth={1.5} />
        </span>
        <div>
          <p className="text-sm font-semibold text-dg-ink-900">{t(`day.${day}`)}</p>
          <span
            className={`mt-1 inline-flex items-center gap-1.5 text-xs font-medium ${
              active ? 'text-dg-success' : 'text-dg-text-muted'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${active ? 'bg-dg-success' : 'bg-dg-border-strong'}`}
              aria-hidden="true"
            />
            {active ? t('active') : t('closed')}
          </span>
        </div>
      </div>

      <div className="min-w-0">
        {!active ? (
          <p className="text-sm text-dg-text-muted" data-testid={`closed-${day}`}>
            {t('closedHint')}
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {slots.map((slot, index) => (
              <li key={`${day}-${index}`} className="flex flex-wrap items-end gap-3">
                <TimeField
                  label={t('from')}
                  value={slot.start}
                  testId={`slot-${day}-${index}-start`}
                  onChange={(value) =>
                    onChange(slots.map((entry, i) => (i === index ? { ...entry, start: value } : entry)))
                  }
                />
                <TimeField
                  label={t('to')}
                  value={slot.end}
                  testId={`slot-${day}-${index}-end`}
                  onChange={(value) =>
                    onChange(slots.map((entry, i) => (i === index ? { ...entry, end: value } : entry)))
                  }
                />
                <button
                  type="button"
                  data-testid={`remove-slot-${day}-${index}`}
                  onClick={() => onChange(slots.filter((_, i) => i !== index))}
                  className="mb-0.5 inline-flex h-9 w-9 items-center justify-center rounded-md text-dg-danger transition hover:bg-dg-danger-subtle"
                  aria-label={t('removeSlot')}
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" strokeWidth={1.5} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex items-center gap-2 md:justify-end">
        <button
          type="button"
          data-testid={`add-slot-${day}`}
          onClick={() => onChange([...slots, { start: '09:00', end: '17:00' }])}
          className="inline-flex min-h-9 items-center gap-1 text-sm font-semibold text-dg-saffron-600 transition hover:text-dg-saffron-700"
        >
          <Plus className="h-4 w-4" aria-hidden="true" strokeWidth={1.5} />
          {t('addSlot')}
        </button>

        <div className="relative" data-day-menu-root>
          <button
            type="button"
            data-testid={`day-menu-${day}`}
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            onClick={onToggleMenu}
            className="inline-flex h-9 w-9 items-center justify-center rounded-md text-dg-text-muted transition hover:bg-dg-clay-50 hover:text-dg-ink-900"
            aria-label={t('dayMenu')}
          >
            <MoreVertical className="h-4 w-4" aria-hidden="true" strokeWidth={1.5} />
          </button>
          {menuOpen ? (
            <div
              role="menu"
              className="absolute end-0 z-20 mt-1 w-40 overflow-hidden rounded-lg border border-dg-border-subtle bg-white py-1 shadow-lg"
            >
              <button
                type="button"
                role="menuitem"
                onClick={onClearDay}
                className="flex w-full px-3 py-2 text-left text-sm text-dg-danger hover:bg-dg-danger-subtle"
              >
                {t('clearDay')}
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function TimeField({
  label,
  value,
  testId,
  onChange,
}: {
  label: string;
  value: string;
  testId: string;
  onChange: (value: string) => void;
}): React.ReactElement {
  const id = React.useId();

  return (
    <span className="inline-flex flex-col gap-1">
      <label htmlFor={id} className="text-[11px] font-medium uppercase tracking-wide text-dg-text-muted">
        {label}
      </label>
      <span className="relative">
        <Clock
          className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-dg-text-muted"
          aria-hidden="true"
          strokeWidth={1.5}
        />
        <input
          id={id}
          type="time"
          value={value}
          data-testid={testId}
          onChange={(event) => onChange(event.target.value)}
          className="h-10 w-[7.5rem] rounded-lg border border-dg-border-subtle bg-white pl-8 pr-2 text-sm text-dg-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-dg-border-focus"
        />
      </span>
    </span>
  );
}

function seedWeek(initial: DoctorAvailability): Record<number, AvailabilitySlot[]> {
  const start: Record<number, AvailabilitySlot[]> = {};
  for (const day of DAYS) start[day] = [];
  for (const entry of initial.weekly) {
    start[entry.dayOfWeek] = entry.slots.map((slot) => ({ ...slot }));
  }
  return start;
}

function seedOverrides(initial: DoctorAvailability): AvailabilityOverride[] {
  return initial.overrides.map((entry) => ({
    date: entry.date.slice(0, 10),
    isUnavailable: entry.isUnavailable,
    slots: (entry.slots ?? []).map((slot) => ({ ...slot })),
  }));
}

function BreaksPanel({
  overrides,
  onChange,
  onClose,
}: {
  overrides: AvailabilityOverride[];
  onChange: (next: AvailabilityOverride[]) => void;
  onClose: () => void;
}): React.ReactElement {
  const t = useTranslations('availability');
  const [draftDate, setDraftDate] = React.useState('');
  const [draftUnavailable, setDraftUnavailable] = React.useState(true);
  const [draftSlots, setDraftSlots] = React.useState<AvailabilitySlot[]>([
    { start: '09:00', end: '13:00' },
  ]);
  const [draftError, setDraftError] = React.useState<string | null>(null);

  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  function addOverride(): void {
    setDraftError(null);

    if (!draftDate) {
      setDraftError(t('breaksNeedDate'));
      return;
    }

    if (overrides.some((entry) => entry.date.slice(0, 10) === draftDate)) {
      setDraftError(t('breaksDuplicateDate'));
      return;
    }

    if (!draftUnavailable && draftSlots.length === 0) {
      setDraftError(t('breaksNeedSlot'));
      return;
    }

    onChange([
      ...overrides,
      {
        date: draftDate,
        isUnavailable: draftUnavailable,
        slots: draftUnavailable ? [] : draftSlots.map((slot) => ({ ...slot })),
      },
    ]);
    setDraftDate('');
    setDraftUnavailable(true);
    setDraftSlots([{ start: '09:00', end: '13:00' }]);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-dg-ink-900/40 p-4 sm:items-center"
      data-testid="breaks-panel"
      role="dialog"
      aria-modal="true"
      aria-labelledby="breaks-panel-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-dg-border-subtle bg-white shadow-xl">
        <div className="border-b border-dg-border-subtle px-5 py-4">
          <h2 id="breaks-panel-title" className="font-display text-lg text-dg-ink-900">
            {t('breaksHeading')}
          </h2>
          <p className="mt-1 text-sm text-dg-text-muted">{t('breaksIntro')}</p>
        </div>

        <div className="space-y-4 px-5 py-4">
          {overrides.length === 0 ? (
            <p className="text-sm text-dg-text-muted" data-testid="breaks-empty">
              {t('breaksEmpty')}
            </p>
          ) : (
            <ul className="space-y-2" data-testid="breaks-list">
              {[...overrides]
                .sort((a, b) => a.date.localeCompare(b.date))
                .map((entry) => (
                  <li
                    key={entry.date}
                    data-testid="breaks-item"
                    data-date={entry.date.slice(0, 10)}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dg-border-subtle px-3 py-2 text-sm"
                  >
                    <div>
                      <p className="font-medium text-dg-ink-900">{entry.date.slice(0, 10)}</p>
                      <p className="text-dg-text-muted">
                        {entry.isUnavailable
                          ? t('breaksUnavailable')
                          : (entry.slots ?? []).map((slot) => `${slot.start}–${slot.end}`).join(', ')}
                      </p>
                    </div>
                    <button
                      type="button"
                      data-testid="breaks-remove"
                      onClick={() =>
                        onChange(overrides.filter((row) => row.date.slice(0, 10) !== entry.date.slice(0, 10)))
                      }
                      className="text-sm font-medium text-dg-danger hover:underline"
                    >
                      {t('breaksRemove')}
                    </button>
                  </li>
                ))}
            </ul>
          )}

          <div className="rounded-lg border border-dg-border-subtle bg-dg-surface-sunken p-4">
            <div className="flex flex-col gap-3">
              <label className="flex flex-col gap-1 text-sm">
                <span className="font-medium text-dg-ink-900">{t('breaksDate')}</span>
                <input
                  type="date"
                  value={draftDate}
                  data-testid="breaks-date"
                  onChange={(event) => setDraftDate(event.target.value)}
                  className="h-10 rounded-lg border border-dg-border-subtle bg-white px-3 text-sm text-dg-text"
                />
              </label>

              <label className="flex items-center gap-2 text-sm text-dg-text">
                <input
                  type="checkbox"
                  checked={draftUnavailable}
                  data-testid="breaks-unavailable"
                  onChange={(event) => setDraftUnavailable(event.target.checked)}
                  className="size-4 accent-dg-primary"
                />
                {t('breaksUnavailable')}
              </label>

              {!draftUnavailable ? (
                <div className="space-y-2">
                  <p className="text-sm font-medium text-dg-ink-900">{t('breaksCustomHours')}</p>
                  {draftSlots.map((slot, index) => (
                    <div key={index} className="flex flex-wrap items-end gap-3">
                      <TimeField
                        label={t('from')}
                        value={slot.start}
                        testId={`breaks-slot-${index}-start`}
                        onChange={(value) =>
                          setDraftSlots((current) =>
                            current.map((entry, i) => (i === index ? { ...entry, start: value } : entry)),
                          )
                        }
                      />
                      <TimeField
                        label={t('to')}
                        value={slot.end}
                        testId={`breaks-slot-${index}-end`}
                        onChange={(value) =>
                          setDraftSlots((current) =>
                            current.map((entry, i) => (i === index ? { ...entry, end: value } : entry)),
                          )
                        }
                      />
                      <button
                        type="button"
                        onClick={() => setDraftSlots((current) => current.filter((_, i) => i !== index))}
                        className="mb-0.5 text-sm text-dg-danger"
                      >
                        {t('removeSlot')}
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() => setDraftSlots((current) => [...current, { start: '14:00', end: '17:00' }])}
                    className="text-sm font-semibold text-dg-saffron-600"
                  >
                    + {t('addSlot')}
                  </button>
                </div>
              ) : null}

              {draftError ? (
                <p role="alert" className="text-sm font-medium text-dg-danger" data-testid="breaks-error">
                  {draftError}
                </p>
              ) : null}

              <button
                type="button"
                data-testid="breaks-add"
                onClick={addOverride}
                className="inline-flex min-h-9 items-center justify-center rounded-lg border border-dg-saffron-200 bg-dg-saffron-50 px-4 text-sm font-semibold text-dg-saffron-700"
              >
                {t('breaksAdd')}
              </button>
            </div>
          </div>
        </div>

        <div className="border-t border-dg-border-subtle px-5 py-4">
          <button
            type="button"
            data-testid="breaks-close"
            onClick={onClose}
            className="landing-solid-btn min-h-touch w-full justify-center"
          >
            {t('breaksClose')}
          </button>
          <p className="mt-2 text-center text-xs text-dg-text-muted">
            {t('breaksCount', { count: overrides.length })}
          </p>
        </div>
      </div>
    </div>
  );
}
