'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import { Badge, Button, Card, CardBody, CardHeader, CardTitle } from '@dheergayush/ui';
import type {
  Consultation,
  ConsultationNotes,
  MedicalReport,
  Prescription,
  PrescriptionMedicine,
} from '@dheergayush/client-ts';

import {
  consultationPrescriptionsAction,
  consultationReportsAction,
  issuePrescriptionAction,
  notesAction,
  saveNotesAction,
} from '../../clinical-actions';
import { MedicinePicker } from './medicine-picker';
import { ReportViewer } from './report-viewer';

/**
 * The Vaidya's working surface during and after a call.
 *
 * Three things, in the order they are used: the patient's reports, the clinical notes,
 * and the prescription. They are one component rather than three because a doctor moves
 * between them continuously — reading a blood report *while* typing findings — and
 * three separately-loading panels would each flash their own spinner.
 *
 * **Only the doctor sees this.** The patient's view of the same consultation is the
 * call, and afterwards their records page.
 */
export function ClinicalPanel({
  consultation,
  layout = 'stacked',
}: {
  consultation: Consultation;
  /**
   * `column` is the workspace's narrow right-hand rail; `stacked` is the full-width
   * post-consultation view. The difference is only spacing and card chrome — the same
   * component either way, so a doctor tidying notes after the call sees the form they
   * used during it.
   */
  layout?: 'stacked' | 'column';
}): React.ReactElement {
  const t = useTranslations('clinical');

  const [reports, setReports] = React.useState<MedicalReport[]>([]);
  const [notes, setNotes] = React.useState<ConsultationNotes | null>(null);
  const [prescriptions, setPrescriptions] = React.useState<Prescription[]>([]);
  const [loaded, setLoaded] = React.useState(false);

  const consultationId = consultation.id;

  React.useEffect(() => {
    let cancelled = false;

    void (async () => {
      const [reportResult, noteResult, prescriptionResult] = await Promise.all([
        consultationReportsAction(consultationId),
        notesAction(consultationId),
        consultationPrescriptionsAction(consultationId),
      ]);

      if (cancelled) return;

      if (reportResult.ok) setReports(reportResult.data.data);
      if (noteResult.ok) setNotes(noteResult.data);
      if (prescriptionResult.ok) setPrescriptions(prescriptionResult.data.data);
      setLoaded(true);
    })();

    return () => {
      cancelled = true;
    };
  }, [consultationId]);

  return (
    <div
      className={layout === 'column' ? 'grid gap-4' : 'mt-8 grid gap-6'}
      data-testid="clinical-panel"
      data-loaded={loaded}
    >
      {/*
        Shown in both layouts, including beside the video.

        This was briefly dropped from the column layout on the grounds that the context
        panel across the video already lists reports. It does — but that panel is a
        snapshot fetched once when the workspace mounts, and it is behind a tab. A
        patient who uploads a scan *during* the call would not appear in it, and the
        doctor would be looking at a Reports tab that said the file was not there while
        the patient insisted they had sent it. This card reloads with the consultation,
        so it is the one that has to carry the in-call case.
      */}
      <Card>
        <CardHeader>
          <CardTitle as="h2">{t('reportsHeading')}</CardTitle>
        </CardHeader>
        <CardBody>
          <ReportViewer reports={reports} />
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle as="h2">{t('notesHeading')}</CardTitle>
        </CardHeader>
        <CardBody>
          <NotesEditor consultationId={consultationId} initial={notes} onSaved={setNotes} />
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle as="h2">{t('prescriptionHeading')}</CardTitle>
        </CardHeader>
        <CardBody>
          <PrescriptionBuilder
            consultationId={consultationId}
            issued={prescriptions}
            onIssued={(prescription) => setPrescriptions((current) => [...current, prescription])}
          />
        </CardBody>
      </Card>
    </div>
  );
}

// ------------------------------------------------------------------- the notes --

/**
 * The clinical note.
 *
 * Saved explicitly rather than on a debounce. A doctor typing a diagnosis mid-sentence
 * does not want half of it persisted, and an autosave that fires during a call competes
 * with the call for the same flaky connection.
 */
function NotesEditor({
  consultationId,
  initial,
  onSaved,
}: {
  consultationId: string;
  initial: ConsultationNotes | null;
  onSaved: (notes: ConsultationNotes) => void;
}): React.ReactElement {
  const t = useTranslations('clinical');

  const [chiefComplaint, setChiefComplaint] = React.useState('');
  const [findings, setFindings] = React.useState('');
  const [diagnosis, setDiagnosis] = React.useState('');
  const [prakriti, setPrakriti] = React.useState('');
  const [notes, setNotes] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [saved, setSaved] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  // Seeded once the fetch lands. A `value` bound to props that arrive late would
  // discard whatever the doctor had already typed.
  const seeded = React.useRef(false);

  React.useEffect(() => {
    if (!initial || seeded.current) return;
    seeded.current = true;

    setChiefComplaint(initial.chiefComplaint ?? '');
    setFindings(initial.findings ?? '');
    setDiagnosis((initial.diagnosis ?? []).map((entry) => entry.name).join(', '));
    setPrakriti(initial.prakriti ?? '');
    setNotes(initial.notes ?? '');
  }, [initial]);

  async function save(): Promise<void> {
    setBusy(true);
    setError(null);
    setSaved(false);

    try {
      const result = await saveNotesAction(consultationId, {
        chiefComplaint,
        findings,
        // Comma-separated in the box, structured on the wire. A doctor should not have
        // to press "add" four times, and the history endpoint needs them separated.
        diagnosis: diagnosis
          .split(',')
          .map((name) => name.trim())
          .filter(Boolean)
          .map((name) => ({ name })),
        prakriti: prakriti.trim() || null,
        notes,
      });

      if (!result.ok) {
        setError(t('errors.notesFailed'));
        return;
      }

      onSaved(result.data);
      setSaved(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-4">
      <Field
        id="chief-complaint"
        label={t('chiefComplaint')}
        testId="notes-chief-complaint"
        value={chiefComplaint}
        onChange={setChiefComplaint}
      />
      <Field
        id="findings"
        label={t('findings')}
        testId="notes-findings"
        rows={3}
        value={findings}
        onChange={setFindings}
      />
      <Field
        id="diagnosis"
        label={t('diagnosis')}
        help={t('diagnosisHelp')}
        testId="notes-diagnosis"
        value={diagnosis}
        onChange={setDiagnosis}
      />
      <Field
        id="prakriti"
        label={t('prakriti')}
        help={t('prakritiHelp')}
        testId="notes-prakriti"
        value={prakriti}
        onChange={setPrakriti}
      />
      <Field
        id="notes"
        label={t('otherNotes')}
        testId="notes-other"
        rows={3}
        value={notes}
        onChange={setNotes}
      />

      <div className="flex items-center gap-3">
        <Button loading={busy} data-testid="notes-save" onClick={() => void save()}>
          {t('saveNotes')}
        </Button>
        {saved ? (
          <span role="status" data-testid="notes-saved" className="text-sm text-dg-success">
            {t('notesSaved')}
          </span>
        ) : null}
      </div>

      {error ? (
        <p role="alert" data-testid="notes-error" className="text-sm font-medium text-dg-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

// ------------------------------------------------------------ the prescription --

const EMPTY_MEDICINE: PrescriptionMedicine = {
  name: '',
  dosage: '',
  timing: '',
  durationDays: 7,
  anupana: null,
  instructions: null,
  quantity: 1,
};

/**
 * Writing a prescription.
 *
 * **An issued prescription is never edited.** Once one exists, this offers a
 * *correction* — a new prescription carrying `supersedesId` — and says so, because a
 * doctor who thinks they are fixing a typo needs to know a second document is going to
 * exist. The old one stays retrievable; a pharmacist may already be holding it.
 */
function PrescriptionBuilder({
  consultationId,
  issued,
  onIssued,
}: {
  consultationId: string;
  issued: Prescription[];
  onIssued: (prescription: Prescription) => void;
}): React.ReactElement {
  const t = useTranslations('clinical');

  const [medicines, setMedicines] = React.useState<PrescriptionMedicine[]>([
    { ...EMPTY_MEDICINE },
  ]);
  const [advice, setAdvice] = React.useState('');
  const [dietAdvice, setDietAdvice] = React.useState('');
  const [followUp, setFollowUp] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  // The most recent prescription that has not itself been superseded.
  const current = issued.filter(
    (prescription) => !issued.some((other) => other.supersedesId === prescription.id),
  );
  const correcting = current[current.length - 1] ?? null;

  function update(index: number, patch: Partial<PrescriptionMedicine>): void {
    setMedicines((rows) => rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  }

  async function issue(): Promise<void> {
    setError(null);

    const filled = medicines.filter((medicine) => medicine.name.trim().length > 0);

    if (filled.length === 0) {
      setError(t('errors.needMedicine'));
      return;
    }

    setBusy(true);

    try {
      const result = await issuePrescriptionAction(consultationId, {
        medicines: filled.map((medicine) => ({
          ...medicine,
          name: medicine.name.trim(),
          dosage: medicine.dosage.trim() || '—',
          timing: medicine.timing.trim() || '—',
        })),
        advice,
        dietAdvice,
        followUpAfterDays: Number(followUp) || null,
        ...(correcting ? { supersedesId: correcting.id } : {}),
      });

      if (!result.ok) {
        setError(
          result.code === 'INVALID_TRANSITION' ? t('errors.notYet') : t('errors.issueFailed'),
        );
        return;
      }

      onIssued(result.data);
      setMedicines([{ ...EMPTY_MEDICINE }]);
      setAdvice('');
      setDietAdvice('');
      setFollowUp('');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-4" data-testid="prescription-builder" data-issued={issued.length}>
      {issued.length > 0 ? (
        <ul className="grid gap-2" data-testid="issued-prescriptions">
          {issued.map((prescription) => (
            <li
              key={prescription.id}
              data-testid="issued-prescription"
              data-prescription-id={prescription.id}
              data-supersedes={prescription.supersedesId ?? ''}
              className="flex flex-wrap items-center gap-3 rounded-md border border-dg-border-subtle px-3 py-2 text-sm"
            >
              <Badge tone={prescription.supersedesId ? 'warning' : 'success'}>
                {prescription.supersedesId ? t('correction') : t('issued')}
              </Badge>
              <span className="text-dg-text">
                {t('medicineCount', { count: prescription.medicines.length })}
              </span>
              {/*
                A pinned formatter, not `toLocaleString()`. The default depends on the
                runtime's locale and time zone, which differ between the Node server
                and the browser — and a text mismatch fails hydration for the whole
                tree, taking every event handler on the page with it.
              */}
              <span className="text-dg-text-muted">
                {formatIssuedAt(prescription.snapshot.issuedAt)}
              </span>
            </li>
          ))}
        </ul>
      ) : null}

      {correcting ? (
        /*
          Said out loud. A doctor expecting to edit needs to know that issuing again
          creates a second document and leaves the first one readable — that is what
          makes the record reconcilable with a printout somebody is already holding.
        */
        <p className="rounded-md bg-dg-warning-subtle px-3 py-2 text-sm text-dg-text" data-testid="correction-notice">
          {t('correctionNotice')}
        </p>
      ) : null}

      {medicines.map((medicine, index) => (
        <fieldset
          key={index}
          data-testid="medicine-row"
          className="grid gap-3 rounded-md border border-dg-border-subtle p-3 sm:grid-cols-2"
        >
          <legend className="px-1 text-sm text-dg-text-muted">
            {t('medicineNumber', { number: index + 1 })}
          </legend>

          {/*
            The catalogue picker, not a plain text box.

            A medicine chosen here carries a `productId`, which is what lets the patient
            see a price and buy it in two taps afterwards. Typing a medicine we do not
            stock still works and is a normal outcome — see the note on the picker.
          */}
          <MedicinePicker
            index={index}
            value={{
              productId: medicine.productId ?? null,
              name: medicine.name,
              form: medicine.form ?? null,
            }}
            onPick={(picked) =>
              update(index, {
                ...(picked.productId ? { productId: picked.productId } : { productId: undefined }),
                name: picked.name,
                ...(picked.form ? { form: picked.form as PrescriptionMedicine['form'] } : {}),
              })
            }
          />
          <Field
            id={`medicine-dosage-${index}`}
            label={t('dosage')}
            testId="medicine-dosage"
            value={medicine.dosage}
            onChange={(value) => update(index, { dosage: value })}
          />
          <Field
            id={`medicine-timing-${index}`}
            label={t('timing')}
            testId="medicine-timing"
            value={medicine.timing}
            onChange={(value) => update(index, { timing: value })}
          />
          <Field
            id={`medicine-anupana-${index}`}
            label={t('anupana')}
            help={t('anupanaHelp')}
            testId="medicine-anupana"
            value={medicine.anupana ?? ''}
            onChange={(value) => update(index, { anupana: value || null })}
          />
          <Field
            id={`medicine-duration-${index}`}
            label={t('durationDays')}
            testId="medicine-duration"
            type="number"
            value={String(medicine.durationDays)}
            onChange={(value) => update(index, { durationDays: Math.max(1, Number(value) || 1) })}
          />
          {/*
            Packs to dispense, chosen rather than derived.

            It would be tempting to compute this from duration and frequency, but
            `dosage` and `timing` are free text a Vaidya types and parsing prose with a
            clinical consequence is not something this platform does. Before this field
            existed `to-cart` sent exactly one pack of everything, so a two-month course
            arrived as a two-week supply and the patient ran out without knowing why.
          */}
          <Field
            id={`medicine-quantity-${index}`}
            label={t('quantity')}
            help={t('quantityHelp')}
            testId="medicine-quantity"
            type="number"
            value={String(medicine.quantity ?? 1)}
            onChange={(value) =>
              update(index, { quantity: Math.min(99, Math.max(1, Number(value) || 1)) })
            }
          />
          <Field
            id={`medicine-instructions-${index}`}
            label={t('instructions')}
            testId="medicine-instructions"
            value={medicine.instructions ?? ''}
            onChange={(value) => update(index, { instructions: value || null })}
          />
        </fieldset>
      ))}

      <div>
        <Button
          type="button"
          variant="ghost"
          data-testid="add-medicine"
          onClick={() => setMedicines((rows) => [...rows, { ...EMPTY_MEDICINE }])}
        >
          {t('addMedicine')}
        </Button>
      </div>

      <Field
        id="advice"
        label={t('advice')}
        testId="prescription-advice"
        rows={2}
        value={advice}
        onChange={setAdvice}
      />
      <Field
        id="diet-advice"
        label={t('dietAdvice')}
        testId="prescription-diet"
        rows={2}
        value={dietAdvice}
        onChange={setDietAdvice}
      />
      <Field
        id="follow-up"
        label={t('followUpAfterDays')}
        testId="prescription-followup"
        type="number"
        value={followUp}
        onChange={setFollowUp}
      />

      <div>
        <Button loading={busy} data-testid="issue-prescription" onClick={() => void issue()}>
          {correcting ? t('issueCorrection') : t('issuePrescription')}
        </Button>
      </div>

      {error ? (
        <p role="alert" data-testid="prescription-error" className="text-sm font-medium text-dg-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** Explicit locale and time zone, so the server and the browser agree exactly. */
function formatIssuedAt(iso: string): string {
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Kolkata',
  }).format(new Date(iso));
}

// ------------------------------------------------------------------- a field --

function Field({
  id,
  label,
  help,
  testId,
  value,
  onChange,
  rows,
  type = 'text',
}: {
  id: string;
  label: string;
  help?: string;
  testId: string;
  value: string;
  onChange: (value: string) => void;
  rows?: number;
  type?: 'text' | 'number';
}): React.ReactElement {
  const shared = {
    id,
    value,
    'data-testid': testId,
    ...(help ? { 'aria-describedby': `${id}-help` } : {}),
    className:
      'w-full rounded-md border border-dg-border-strong bg-dg-surface-raised px-3 py-2 text-base text-dg-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dg-border-focus',
  };

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium text-dg-text">
        {label}
      </label>
      {help ? (
        <p id={`${id}-help`} className="text-xs text-dg-text-muted">
          {help}
        </p>
      ) : null}
      {rows ? (
        <textarea
          {...shared}
          rows={rows}
          onChange={(event) => onChange(event.target.value)}
        />
      ) : (
        <input
          {...shared}
          type={type}
          {...(type === 'number' ? { min: 1 } : {})}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </div>
  );
}
