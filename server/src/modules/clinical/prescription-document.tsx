import { Document, Page, StyleSheet, Text, View, type DocumentProps } from '@react-pdf/renderer';
import { palette } from '@dheergayush/tokens';

/**
 * The prescription, as a printed document.
 *
 * This is the one artefact that leaves the platform. A patient hands it to a
 * pharmacist, and under the Telemedicine Practice Guidelines 2020 it carries legal
 * weight — so it is laid out as a document rather than rendered as a data dump.
 *
 * Four decisions worth knowing, all of them about **paper**:
 *
 * 1. **It is designed for black and white first.** Most patients will print this on a
 *    mono laser at a photocopy shop. Colour is used only for the copper rules; every
 *    piece of information is distinguished by weight, size and position, never by
 *    colour alone. Setting the ink colour to pure black rather than the brand's
 *    near-black `ink` is deliberate — `#1f1a16` on a cheap printer is a muddy grey.
 * 2. **The registration number is set with authority** (spec Section 7): its own line,
 *    in SemiBold, directly under the Vaidya's name, not folded into a footer. It is the
 *    field a pharmacist checks and a regulator asks for.
 * 3. **Generous margins.** 48pt all round. Prescriptions get folded, stapled to a
 *    pharmacy docket, and photographed at an angle; anything near the edge is lost.
 * 4. **The medicines table does not use a table layout.** Each medicine is a block that
 *    cannot break across a page (`wrap={false}`) — a dosage separated from its medicine
 *    name by a page break is a dispensing error.
 */

// Pure black, not `palette.ink`. See note 1.
const INK = '#000000';
const MUTED = '#3d3d3d';
const RULE = palette.copper;

const styles = StyleSheet.create({
  page: {
    paddingTop: 48,
    paddingBottom: 64,
    paddingHorizontal: 48,
    fontFamily: 'Inter',
    fontSize: 10,
    color: INK,
    lineHeight: 1.5,
  },

  masthead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  brand: { fontFamily: 'Fraunces', fontSize: 20, color: INK },
  brandNote: { fontSize: 8, color: MUTED, textTransform: 'uppercase', letterSpacing: 1 },

  // The copper rule under the masthead. 2pt so it survives a fax-quality photocopy.
  ruleThick: { borderBottomWidth: 2, borderBottomColor: RULE, marginTop: 8, marginBottom: 16 },
  ruleThin: { borderBottomWidth: 0.5, borderBottomColor: RULE, marginTop: 14, marginBottom: 14 },

  row: { flexDirection: 'row', justifyContent: 'space-between' },
  column: { flexDirection: 'column', maxWidth: '48%' },

  doctorName: { fontFamily: 'Fraunces', fontSize: 14 },
  qualifications: { fontSize: 9, color: MUTED },
  registration: { fontFamily: 'Inter', fontWeight: 600, fontSize: 10, marginTop: 4 },

  label: { fontSize: 8, color: MUTED, textTransform: 'uppercase', letterSpacing: 0.8 },
  value: { fontSize: 10 },

  sectionHeading: {
    fontFamily: 'Fraunces',
    fontSize: 12,
    marginTop: 18,
    marginBottom: 8,
  },

  medicine: { marginBottom: 12 },
  medicineName: { fontFamily: 'Inter', fontWeight: 600, fontSize: 11 },
  medicineLine: { fontSize: 9.5, color: INK },
  medicineNote: { fontSize: 9, color: MUTED },

  prose: { fontSize: 10, marginBottom: 6 },

  disclaimer: {
    marginTop: 20,
    padding: 10,
    borderWidth: 0.5,
    borderColor: RULE,
    fontSize: 8.5,
    color: INK,
  },

  signature: { marginTop: 28, alignItems: 'flex-end' },
  signatureRule: { width: 180, borderBottomWidth: 0.5, borderBottomColor: INK, marginBottom: 4 },
  signatureName: { fontSize: 9 },

  footer: {
    position: 'absolute',
    bottom: 28,
    left: 48,
    right: 48,
    fontSize: 7.5,
    color: MUTED,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
});

export interface PrescriptionDocumentProps {
  prescriptionId: string;
  issuedAt: Date;
  doctor: { name: string; qualifications: string[]; registrationNumber: string };
  patient: { name: string; age: number | null; gender: string | null };
  medicines: {
    name: string;
    form: string | null;
    dosage: string;
    anupana: string | null;
    timing: string;
    durationDays: number;
    instructions: string | null;
  }[];
  advice: string;
  dietAdvice: string;
  followUpAfterDays: number | null;
  /** Set when this replaces an earlier prescription. Printed, so paper agrees with us. */
  supersedesId: string | null;
}

export function PrescriptionDocument(
  props: PrescriptionDocumentProps,
): React.ReactElement<DocumentProps> {
  const issued = formatDate(props.issuedAt);

  return (
    <Document
      title={`Prescription ${props.prescriptionId}`}
      author={props.doctor.name}
      // No patient name in the metadata. A PDF's title travels in the browser tab, the
      // print dialog and the file manager, none of which are private.
      subject="Ayurvedic prescription"
      creator="Dheergayush"
    >
      <Page size="A4" style={styles.page}>
        <View style={styles.masthead}>
          <Text style={styles.brand}>Dheergayush</Text>
          <Text style={styles.brandNote}>Ayurvedic teleconsultation</Text>
        </View>
        <View style={styles.ruleThick} />

        {/* Who prescribed, and who for. Side by side, because that is how a pharmacist
            reads it: practitioner on the left, patient on the right. */}
        <View style={styles.row}>
          <View style={styles.column}>
            <Text style={styles.doctorName}>{props.doctor.name}</Text>
            {props.doctor.qualifications.length > 0 ? (
              <Text style={styles.qualifications}>{props.doctor.qualifications.join(', ')}</Text>
            ) : null}
            <Text style={styles.registration}>
              AYUSH Reg. No. {props.doctor.registrationNumber}
            </Text>
          </View>

          <View style={styles.column}>
            <Text style={styles.label}>Patient</Text>
            <Text style={styles.value}>{props.patient.name}</Text>
            <Text style={styles.medicineNote}>{describePatient(props.patient)}</Text>
            <Text style={[styles.label, { marginTop: 6 }]}>Date</Text>
            <Text style={styles.value}>{issued}</Text>
          </View>
        </View>

        {props.supersedesId ? (
          <Text style={[styles.medicineNote, { marginTop: 10 }]}>
            This prescription replaces an earlier one issued for the same consultation.
            Please disregard the previous copy.
          </Text>
        ) : null}

        <View style={styles.ruleThin} />

        {props.medicines.length > 0 ? (
          <>
            <Text style={styles.sectionHeading}>Medicines</Text>
            {props.medicines.map((medicine, index) => (
              // `wrap={false}`: a dosage orphaned from its medicine name by a page
              // break is a dispensing error, not a typographic one.
              <View key={index} style={styles.medicine} wrap={false}>
                <Text style={styles.medicineName}>
                  {index + 1}. {medicine.name}
                  {printableForm(medicine.form)}
                </Text>
                <Text style={styles.medicineLine}>
                  {medicine.dosage} · {medicine.timing} · {formatDuration(medicine.durationDays)}
                </Text>
                {medicine.anupana ? (
                  <Text style={styles.medicineNote}>Anupana: {medicine.anupana}</Text>
                ) : null}
                {medicine.instructions ? (
                  <Text style={styles.medicineNote}>{medicine.instructions}</Text>
                ) : null}
              </View>
            ))}
          </>
        ) : null}

        {props.advice ? (
          <>
            <Text style={styles.sectionHeading}>Advice</Text>
            <Text style={styles.prose}>{props.advice}</Text>
          </>
        ) : null}

        {props.dietAdvice ? (
          <>
            <Text style={styles.sectionHeading}>Diet (Pathya)</Text>
            <Text style={styles.prose}>{props.dietAdvice}</Text>
          </>
        ) : null}

        {props.followUpAfterDays ? (
          <>
            <Text style={styles.sectionHeading}>Follow-up</Text>
            <Text style={styles.prose}>
              Please book a follow-up consultation after {formatDuration(props.followUpAfterDays)}.
            </Text>
          </>
        ) : null}

        {/* Required on every prescription (Telemedicine Practice Guidelines 2020, and
            spec Section 7). Boxed rather than set in small print at the foot, because
            it is the line that matters most on the worst day. */}
        <Text style={styles.disclaimer}>
          This prescription follows a teleconsultation and is based on the information
          the patient provided. It is not a substitute for emergency care. If symptoms
          worsen or are severe, call 112 or go to your nearest hospital immediately.
          Questions: support@dheergayush.net · +91 7842736777
        </Text>

        <View style={styles.signature}>
          <View style={styles.signatureRule} />
          <Text style={styles.signatureName}>{props.doctor.name}</Text>
          <Text style={styles.medicineNote}>Reg. No. {props.doctor.registrationNumber}</Text>
          <Text style={styles.medicineNote}>Digitally issued on {issued}</Text>
        </View>

        <View style={styles.footer} fixed>
          <Text>Prescription {props.prescriptionId}</Text>
          <Text
            render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`}
          />
        </View>
      </Page>
    </Document>
  );
}

/**
 * The dosage form in parentheses, or nothing.
 *
 * **`other` is never printed.** It is the enum's catch-all, not a form of medicine, and
 * "Ashwagandharishta (other)" on a document handed to a pharmacist reads as a database
 * field that escaped. Found by rendering a sample and looking at it, which is the only
 * way this kind of thing is ever found.
 */
function printableForm(form: string | null): string {
  return !form || form === 'other' ? '' : ` (${form})`;
}

/** `6 August 2026` — unambiguous. `06/08/2026` reads as June to half the internet. */
function formatDate(date: Date): string {
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  }).format(date);
}

function formatDuration(days: number): string {
  return days === 1 ? '1 day' : `${days} days`;
}

/**
 * "42 years · female", omitting whatever we do not know.
 *
 * Age is required on a prescription. When there is no date of birth on file the line
 * says so rather than printing "0 years", which a pharmacist would read as an infant.
 */
function describePatient(patient: { age: number | null; gender: string | null }): string {
  const parts: string[] = [];

  parts.push(patient.age === null ? 'Age not recorded' : `${patient.age} years`);
  if (patient.gender) parts.push(patient.gender);

  return parts.join(' · ');
}
