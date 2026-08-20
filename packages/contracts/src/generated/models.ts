/* eslint-disable */
/**
 * GENERATED FILE — DO NOT EDIT.
 *
 * Produced by `pnpm generate:clients` from packages/contracts/openapi.yaml.
 * Edit the spec and regenerate. CI regenerates and fails if this file changes,
 * which is what stops the web app and the Flutter app drifting apart (spec 6.2).
 */

/** 24-character hexadecimal MongoDB ObjectId. */
export type ObjectId = string;

/**
 * Money, in paise. Integer everywhere — no floats in the money path
 * (CLAUDE.md rule 5). 49900 is ₹499.
 */
export type Paise = number;

/**
 * Basis points — hundredths of a percent. 1500 is 15%.
 *
 * A rate is money-adjacent, so it obeys the same rule as money itself: integer,
 * never a float (CLAUDE.md rule 5). A percentage stored as `15.0` invites
 * `0.15` somewhere else and the two are indistinguishable in a JSON body until
 * somebody is paid a hundredth of what they are owed. Basis points also make
 * 12.5% representable, which a whole-number percent does not.
 */
export type Bps = number;

export const DeletionRequestStatus = {
  pending: "pending",
  completed: "completed",
  rejected: "rejected",
} as const;

export type DeletionRequestStatus = (typeof DeletionRequestStatus)[keyof typeof DeletionRequestStatus];

/** Every member, in spec order. Useful for exhaustive UI lists and tests. */
export const DELETION_REQUEST_STATUS_VALUES = [
  "pending",
  "completed",
  "rejected",
] as const;

export interface DeletionRequest {
  id: ObjectId;
  status: DeletionRequestStatus;
  /** Why the patient asked. Optional, and never required of them. */
  reason: string | null;
  requestedAt: string;
  actionedAt?: string | null;
  /** Shown to the patient when an erasure is refused. */
  rejectionReason?: string | null;
  /**
   * What will survive the erasure and under which rule. Carried on the response
   * rather than left to the UI, so every client says the same thing about a
   * statutory obligation.
   */
  retentionNotice: string;
}

export interface DeletionRequestInput {
  /**
   * Must be `true`. An erasure request is not something to arrive at by a
   * mis-click, and a body that means nothing but "yes" makes the intent
   * explicit in the audit record.
   */
  confirm: boolean;
  reason?: string;
}

/**
 * An envelope rather than a nullable body, because "no open request" is the
 * common answer and a client should not have to tell an empty response from a
 * failed one. `request` is simply absent when there is none — the same way
 * `Order.delivery` is absent before a parcel is booked.
 */
export interface DeletionRequestEnvelope {
  request?: DeletionRequest;
}

export interface DeletionRequestList {
  items: DeletionRequest[];
  page: number;
  limit: number;
  total: number;
}

export const DeletionAction = {
  complete: "complete",
  reject: "reject",
} as const;

export type DeletionAction = (typeof DeletionAction)[keyof typeof DeletionAction];

/** Every member, in spec order. Useful for exhaustive UI lists and tests. */
export const DELETION_ACTION_VALUES = [
  "complete",
  "reject",
] as const;

export interface DeletionActionInput {
  action: DeletionAction;
  rejectionReason?: string;
}

export const DataExportFileKind = {
  prescription: "prescription",
  report: "report",
} as const;

export type DataExportFileKind = (typeof DataExportFileKind)[keyof typeof DataExportFileKind];

/** Every member, in spec order. Useful for exhaustive UI lists and tests. */
export const DATA_EXPORT_FILE_KIND_VALUES = [
  "prescription",
  "report",
] as const;

export interface DataExportFile {
  kind: DataExportFileKind;
  label: string;
  createdAt: string;
  /** Short-lived and single-purpose. Not a permanent link. */
  downloadUrl: string;
  expiresAt: string;
}

/**
 * DPDP Act 2023 requires consent to be demonstrable, which means queryable — not
 * a boolean somewhere but a record of when it was given and to what.
 */
export interface ConsentRecord {
  consentedAt: string | null;
  /** The privacy notice in force when consent was given. */
  policyVersion: string | null;
}

export const UserRole = {
  patient: "patient",
  doctor: "doctor",
  admin: "admin",
} as const;

export type UserRole = (typeof UserRole)[keyof typeof UserRole];

/** Every member, in spec order. Useful for exhaustive UI lists and tests. */
export const USER_ROLE_VALUES = [
  "patient",
  "doctor",
  "admin",
] as const;

export const Gender = {
  male: "male",
  female: "female",
  other: "other",
} as const;

export type Gender = (typeof Gender)[keyof typeof Gender];

/** Every member, in spec order. Useful for exhaustive UI lists and tests. */
export const GENDER_VALUES = [
  "male",
  "female",
  "other",
] as const;

export interface Address {
  id: ObjectId;
  label: string;
  line1: string;
  line2?: string | null;
  city: string;
  state: string;
  pincode: string;
  isDefault: boolean;
}

export const UserStatus = {
  active: "active",
  suspended: "suspended",
} as const;

export type UserStatus = (typeof UserStatus)[keyof typeof UserStatus];

/** Every member, in spec order. Useful for exhaustive UI lists and tests. */
export const USER_STATUS_VALUES = [
  "active",
  "suspended",
] as const;

export interface User {
  id: ObjectId;
  role: UserRole;
  /** E.164. Redacted from every log line (CLAUDE.md rule 8). */
  phone: string;
  name: string;
  email?: string | null;
  gender?: Gender;
  dateOfBirth?: string | null;
  preferredLanguage: string;
  /**
   * IANA zone, defaulting to `Asia/Kolkata`. Answers "where is this person",
   * which is a different question from the timezone a medicine reminder is
   * anchored to — changing this does not reschedule a course already running.
   */
  timezone: string;
  addresses?: Address[];
  /**
   * Patient-authored, and clinically relevant in Ayurveda — a weaver's shoulder
   * and a driver's back are different conversations. Read-only to a practitioner:
   * it is the patient's account of themselves, not a field a doctor corrects.
   */
  occupation?: string | null;
  /** Patient-authored. Shown to the treating practitioner during a consultation. */
  allergies?: string[];
  /** DPDP Act 2023 consent capture. */
  consentedAt?: string | null;
  status: UserStatus;
  /**
   * Set when the user finishes first-time profile setup (save or skip). Null
   * means they still owe the onboarding step after registration.
   */
  profileCompletedAt?: string | null;
  createdAt: string;
}

export const ConsultationType = {
  paid: "paid",
  followUp: "follow_up",
} as const;

export type ConsultationType = (typeof ConsultationType)[keyof typeof ConsultationType];

/** Every member, in spec order. Useful for exhaustive UI lists and tests. */
export const CONSULTATION_TYPE_VALUES = [
  "paid",
  "follow_up",
] as const;

/**
 * created -> awaiting_payment -> ringing -> accepted -> in_call -> completed,
 * with rejected / timeout / cancelled / failed -> refunded as terminal branches.
 * Transitions are enforced by the state machine in ConsultationService; an
 * illegal transition throws rather than silently no-opping.
 */
export const ConsultationStatus = {
  created: "created",
  awaitingPayment: "awaiting_payment",
  ringing: "ringing",
  accepted: "accepted",
  inCall: "in_call",
  completed: "completed",
  rejected: "rejected",
  timeout: "timeout",
  cancelled: "cancelled",
  failed: "failed",
  refunded: "refunded",
} as const;

export type ConsultationStatus = (typeof ConsultationStatus)[keyof typeof ConsultationStatus];

/** Every member, in spec order. Useful for exhaustive UI lists and tests. */
export const CONSULTATION_STATUS_VALUES = [
  "created",
  "awaiting_payment",
  "ringing",
  "accepted",
  "in_call",
  "completed",
  "rejected",
  "timeout",
  "cancelled",
  "failed",
  "refunded",
] as const;

export interface ConsultationTimestamps {
  ringingAt?: string | null;
  acceptedAt?: string | null;
  joinedAt?: string | null;
  endedAt?: string | null;
}

/**
 * `...JoinedAt` and `...LeftAt` are the edges of a participant's presence in the
 * call; `...LastSeenAt` is their most recent heartbeat. The three answer
 * different questions — "did they ever arrive", "did they say goodbye", and "are
 * they still there right now" — and a dropped network only moves the third.
 */
export interface ConsultationParticipants {
  patientJoinedAt?: string | null;
  doctorJoinedAt?: string | null;
  patientLeftAt?: string | null;
  doctorLeftAt?: string | null;
  patientLastSeenAt?: string | null;
  doctorLastSeenAt?: string | null;
}

export const ConsultationFailureReason = {
  tokenError: "token_error",
  noPeer: "no_peer",
  joinFailed: "join_failed",
  networkLost: "network_lost",
  other: "other",
} as const;

export type ConsultationFailureReason = (typeof ConsultationFailureReason)[keyof typeof ConsultationFailureReason];

/** Every member, in spec order. Useful for exhaustive UI lists and tests. */
export const CONSULTATION_FAILURE_REASON_VALUES = [
  "token_error",
  "no_peer",
  "join_failed",
  "network_lost",
  "other",
] as const;

export const CancelledBy = {
  patient: "patient",
  doctor: "doctor",
  system: "system",
} as const;

export type CancelledBy = (typeof CancelledBy)[keyof typeof CancelledBy];

/** Every member, in spec order. Useful for exhaustive UI lists and tests. */
export const CANCELLED_BY_VALUES = [
  "patient",
  "doctor",
  "system",
] as const;

/**
 * Immutable, written at creation. The only kind of denormalisation permitted —
 * a fee change or a name correction must not rewrite history.
 */
export interface ConsultationSnapshot {
  doctorName: string;
  doctorRegNo: string;
  fee: Paise;
}

export interface Consultation {
  id: ObjectId;
  patientId: ObjectId;
  doctorId: ObjectId;
  type: ConsultationType;
  status: ConsultationStatus;
  /** Always `roomId(consultationId)` from the shared constants. */
  roomId: string;
  /** Identical to `roomId`. */
  agoraChannel: string;
  paymentId?: ObjectId;
  followUpPlanId?: ObjectId;
  refundId?: ObjectId;
  /** Clinical free text. Redacted from every log line. */
  symptoms?: string;
  reportIds?: ObjectId[];
  /** null means on-demand. */
  scheduledAt?: string | null;
  timestamps: ConsultationTimestamps;
  participants: ConsultationParticipants;
  failureReason?: ConsultationFailureReason;
  cancelledBy?: CancelledBy;
  snapshot: ConsultationSnapshot;
  createdAt: string;
}

export const PrescriptionKind = {
  digital: "digital",
  uploaded: "uploaded",
} as const;

export type PrescriptionKind = (typeof PrescriptionKind)[keyof typeof PrescriptionKind];

/** Every member, in spec order. Useful for exhaustive UI lists and tests. */
export const PRESCRIPTION_KIND_VALUES = [
  "digital",
  "uploaded",
] as const;

export const ProductForm = {
  churna: "churna",
  kashaya: "kashaya",
  taila: "taila",
  ghrita: "ghrita",
  vati: "vati",
  bhasma: "bhasma",
  lehya: "lehya",
  other: "other",
} as const;

export type ProductForm = (typeof ProductForm)[keyof typeof ProductForm];

/** Every member, in spec order. Useful for exhaustive UI lists and tests. */
export const PRODUCT_FORM_VALUES = [
  "churna",
  "kashaya",
  "taila",
  "ghrita",
  "vati",
  "bhasma",
  "lehya",
  "other",
] as const;

export interface PrescriptionMedicine {
  /**
   * Null when the medicine is not in our catalogue, which is a normal case
   * rather than a gap — a Vaidya prescribes what the patient needs, and a
   * platform that could only prescribe what it sells would be a shop with a
   * doctor attached.
   */
  productId?: ObjectId;
  name: string;
  form?: ProductForm;
  dosage: string;
  /** The vehicle the medicine is taken with. */
  anupana?: string | null;
  timing: string;
  durationDays: number;
  instructions?: string | null;
  /**
   * How many packs to dispense. Chosen by the practitioner, never derived from
   * `dosage` or `timing` — those are free text a Vaidya types, and parsing prose
   * that has a clinical consequence when it is read wrong is not something this
   * platform does. Null on prescriptions issued before this field existed, and
   * treated as 1.
   */
  quantity?: number | null;
}

/** Immutable. Printed on the PDF the patient shows a pharmacist. */
export interface PrescriptionSnapshot {
  doctorName: string;
  qualifications: string[];
  registrationNumber: string;
  issuedAt: string;
}

export interface Prescription {
  id: ObjectId;
  consultationId: ObjectId;
  doctorId: ObjectId;
  patientId: ObjectId;
  kind: PrescriptionKind;
  medicines: PrescriptionMedicine[];
  advice?: string;
  dietAdvice?: string;
  followUpAfterDays?: number | null;
  uploadedFileUrl?: string | null;
  pdfUrl?: string | null;
  supersedesId?: ObjectId;
  snapshot: PrescriptionSnapshot;
  createdAt?: string;
}

export interface MedicalReport {
  id: ObjectId;
  patientId: ObjectId;
  consultationId?: ObjectId;
  /** Short-TTL signed URL, minted per request. */
  fileUrl?: string | null;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

/** Immutable snapshot. The price the patient actually paid. */
export interface OrderItem {
  productId: ObjectId;
  name: string;
  brand: string;
  sku: string;
  unitPrice: Paise;
  quantity: number;
  gstRate: number;
}

/** Immutable snapshot, so editing the address book cannot rewrite an order. */
export interface OrderAddress {
  name: string;
  phone: string;
  line1: string;
  line2?: string | null;
  city: string;
  state: string;
  pincode: string;
}

export interface OrderAmounts {
  subtotal: Paise;
  deliveryFee: Paise;
  discount: Paise;
  gstTotal: Paise;
  grandTotal: Paise;
}

/**
 * pending_payment -> confirmed -> packed -> shipped -> out_for_delivery ->
 * delivered, plus cancelled / returned / refunded. Stock is decremented in the
 * same transaction as pending_payment -> confirmed.
 */
export const OrderStatus = {
  pendingPayment: "pending_payment",
  confirmed: "confirmed",
  packed: "packed",
  shipped: "shipped",
  outForDelivery: "out_for_delivery",
  delivered: "delivered",
  cancelled: "cancelled",
  returned: "returned",
  refunded: "refunded",
} as const;

export type OrderStatus = (typeof OrderStatus)[keyof typeof OrderStatus];

/** Every member, in spec order. Useful for exhaustive UI lists and tests. */
export const ORDER_STATUS_VALUES = [
  "pending_payment",
  "confirmed",
  "packed",
  "shipped",
  "out_for_delivery",
  "delivered",
  "cancelled",
  "returned",
  "refunded",
] as const;

export interface OrderTimelineEntry {
  status: OrderStatus;
  at: string;
  note?: string | null;
}

export interface OrderDelivery {
  partner?: string | null;
  awb?: string | null;
  trackingUrl?: string | null;
  estimatedAt?: string | null;
  deliveredAt?: string | null;
}

export interface Order {
  id: ObjectId;
  /** Human-quotable, e.g. DG-2026-000123. */
  orderNumber: string;
  userId: ObjectId;
  prescriptionId?: ObjectId;
  items: OrderItem[];
  address: OrderAddress;
  amounts: OrderAmounts;
  paymentId?: ObjectId;
  status: OrderStatus;
  timeline: OrderTimelineEntry[];
  delivery?: OrderDelivery;
  invoiceUrl?: string | null;
  createdAt: string;
}

export const NotificationChannel = {
  push: "push",
  sms: "sms",
  email: "email",
  inapp: "inapp",
} as const;

export type NotificationChannel = (typeof NotificationChannel)[keyof typeof NotificationChannel];

/** Every member, in spec order. Useful for exhaustive UI lists and tests. */
export const NOTIFICATION_CHANNEL_VALUES = [
  "push",
  "sms",
  "email",
  "inapp",
] as const;

export const NotificationChannelStatus = {
  queued: "queued",
  sent: "sent",
  failed: "failed",
} as const;

export type NotificationChannelStatus = (typeof NotificationChannelStatus)[keyof typeof NotificationChannelStatus];

/** Every member, in spec order. Useful for exhaustive UI lists and tests. */
export const NOTIFICATION_CHANNEL_STATUS_VALUES = [
  "queued",
  "sent",
  "failed",
] as const;

export interface NotificationChannelState {
  channel: NotificationChannel;
  status: NotificationChannelStatus;
  sentAt?: string | null;
}

export interface Notification {
  id: ObjectId;
  /**
   * Open string, not an enum — v2 features (medicine reminders, health tips)
   * become new type values rather than new infrastructure.
   */
  type: string;
  title: string;
  body: string;
  /** Deep-link payload. */
  data?: Record<string, unknown>;
  channels?: NotificationChannelState[];
  readAt?: string | null;
  createdAt: string;
}

export const MedicineReminderSource = {
  prescription: "prescription",
  standalone: "standalone",
} as const;

export type MedicineReminderSource = (typeof MedicineReminderSource)[keyof typeof MedicineReminderSource];

/** Every member, in spec order. Useful for exhaustive UI lists and tests. */
export const MEDICINE_REMINDER_SOURCE_VALUES = [
  "prescription",
  "standalone",
] as const;

/**
 * Copied from `prescription.medicines[medicineIndex]` at creation, or typed by the
 * patient for a standalone reminder.
 *
 * A denormalised copy, and permitted as an **immutable snapshot** (docs/data-model
 * rule): a prescription can never be edited, so the source of these fields cannot
 * drift away from the copy. It also means dose history stays readable after the
 * prescription it came from has been superseded.
 */
export interface ReminderSnapshot {
  medicineName: string;
  dosage?: string | null;
  /** The vehicle it is taken with — warm water, honey, ghee. */
  anupana?: string | null;
  form?: ProductForm;
}

/**
 * active -> paused -> active, and either may end at completed or cancelled.
 * `completed` is written by the server when the course runs past `endsOn`;
 * `cancelled` is the patient stopping it. Both are terminal — dose history is
 * anchored to the reminder that produced it, so reviving one would extend a course
 * whose adherence has already been reported.
 */
export const ReminderStatus = {
  active: "active",
  paused: "paused",
  completed: "completed",
  cancelled: "cancelled",
} as const;

export type ReminderStatus = (typeof ReminderStatus)[keyof typeof ReminderStatus];

/** Every member, in spec order. Useful for exhaustive UI lists and tests. */
export const REMINDER_STATUS_VALUES = [
  "active",
  "paused",
  "completed",
  "cancelled",
] as const;

export interface MedicineReminder {
  id: ObjectId;
  source: MedicineReminderSource;
  prescriptionId?: ObjectId;
  medicineIndex?: number | null;
  snapshot: ReminderSnapshot;
  /**
   * Wall-clock times in `timezone`, sorted and deduplicated. Stored as `HH:mm`
   * rather than as instants because a course is anchored to a clock, not to a
   * moment — the 09:00 dose is 09:00 on every day of the course.
   */
  times: string[];
  /**
   * IANA zone. Defaults from the patient's profile at creation and is
   * independently editable afterwards: changing a profile timezone does not
   * silently shift every dose of a course already under way.
   */
  timezone: string;
  /** 0 is Sunday. Empty means every day. */
  daysOfWeek: number[];
  startsOn: string;
  endsOn?: string | null;
  status: ReminderStatus;
  /**
   * The next instant a dose falls due, in UTC. Derived from the schedule and
   * maintained by the server; null while paused or once finished.
   */
  nextDueAt?: string | null;
  /**
   * True when the prescription this reminder was built from has been replaced by
   * a correction. The reminder is **not** stopped automatically — it is about a
   * medicine, and silently ending somebody's course because their Vaidya fixed a
   * typo is the wrong failure. The client shows a banner asking them to check.
   */
  prescriptionSuperseded: boolean;
  createdAt: string;
}

/**
 * pending -> taken | skipped | missed, and missed -> taken | skipped so a dose that
 * was taken without being tapped can be corrected. `taken` and `skipped` are final.
 */
export const DoseStatus = {
  pending: "pending",
  taken: "taken",
  skipped: "skipped",
  missed: "missed",
} as const;

export type DoseStatus = (typeof DoseStatus)[keyof typeof DoseStatus];

/** Every member, in spec order. Useful for exhaustive UI lists and tests. */
export const DOSE_STATUS_VALUES = [
  "pending",
  "taken",
  "skipped",
  "missed",
] as const;

export interface DoseLog {
  id: ObjectId;
  reminderId: ObjectId;
  /** Snapshotted, so history stays readable after a reminder ends. */
  medicineName: string;
  dueAt: string;
  localDate: string;
  localTime: string;
  timezone: string;
  status: DoseStatus;
  actedAt?: string | null;
}

/**
 * The whole of what is held about one person.
 *
 * Every section is the **same shape the app already shows** — a `Consultation`
 * here is the `Consultation` the patient sees in their history, not a dump of the
 * stored document. That is deliberate: an export built from raw collections drifts
 * the moment a field is added, and a raw dump leaks internal fields the patient
 * cannot interpret and we did not intend to publish.
 */
export interface DataExport {
  generatedAt: string;
  retentionNotice: string;
  profile: User;
  addresses: Address[];
  consent: ConsentRecord;
  consultations: Consultation[];
  prescriptions: Prescription[];
  reports: MedicalReport[];
  orders: Order[];
  notifications: Notification[];
  medicineReminders: MedicineReminder[];
  doses: DoseLog[];
  files: DataExportFile[];
}

export interface ErrorDetail {
  /** Stable SNAKE_CASE code. Part of the contract. */
  code: string;
  /** Human-readable. Never switch on this. */
  message: string;
  details?: Record<string, unknown> | null;
}

export interface ErrorEnvelope {
  error: ErrorDetail;
}

export interface Acknowledgement {
  ok: boolean;
}

export interface CountResponse {
  count: number;
}

export interface SignedUrl {
  url: string;
  expiresAt: string;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
}

export const HealthStatus = {
  ok: "ok",
  degraded: "degraded",
} as const;

export type HealthStatus = (typeof HealthStatus)[keyof typeof HealthStatus];

/** Every member, in spec order. Useful for exhaustive UI lists and tests. */
export const HEALTH_STATUS_VALUES = [
  "ok",
  "degraded",
] as const;

export const DependencyStatus = {
  connected: "connected",
  disconnected: "disconnected",
} as const;

export type DependencyStatus = (typeof DependencyStatus)[keyof typeof DependencyStatus];

/** Every member, in spec order. Useful for exhaustive UI lists and tests. */
export const DEPENDENCY_STATUS_VALUES = [
  "connected",
  "disconnected",
] as const;

export interface HealthReport {
  status: HealthStatus;
  mongo: DependencyStatus;
  redis: DependencyStatus;
  version: string;
}

export const DevicePlatform = {
  ios: "ios",
  android: "android",
  web: "web",
} as const;

export type DevicePlatform = (typeof DevicePlatform)[keyof typeof DevicePlatform];

/** Every member, in spec order. Useful for exhaustive UI lists and tests. */
export const DEVICE_PLATFORM_VALUES = [
  "ios",
  "android",
  "web",
] as const;

export const VerificationStatus = {
  pending: "pending",
  verified: "verified",
  rejected: "rejected",
} as const;

export type VerificationStatus = (typeof VerificationStatus)[keyof typeof VerificationStatus];

/** Every member, in spec order. Useful for exhaustive UI lists and tests. */
export const VERIFICATION_STATUS_VALUES = [
  "pending",
  "verified",
  "rejected",
] as const;

export const PresenceStatus = {
  available: "available",
  busy: "busy",
  offline: "offline",
} as const;

export type PresenceStatus = (typeof PresenceStatus)[keyof typeof PresenceStatus];

/** Every member, in spec order. Useful for exhaustive UI lists and tests. */
export const PRESENCE_STATUS_VALUES = [
  "available",
  "busy",
  "offline",
] as const;

export const FollowUpPlanStatus = {
  active: "active",
  exhausted: "exhausted",
  expired: "expired",
} as const;

export type FollowUpPlanStatus = (typeof FollowUpPlanStatus)[keyof typeof FollowUpPlanStatus];

/** Every member, in spec order. Useful for exhaustive UI lists and tests. */
export const FOLLOW_UP_PLAN_STATUS_VALUES = [
  "active",
  "exhausted",
  "expired",
] as const;

/**
 * What a client may assert. Deliberately narrower than `DoseStatus`: only the
 * server marks a dose `missed`, and nothing returns one to `pending`.
 */
export const DoseLogAction = {
  taken: "taken",
  skipped: "skipped",
} as const;

export type DoseLogAction = (typeof DoseLogAction)[keyof typeof DoseLogAction];

/** Every member, in spec order. Useful for exhaustive UI lists and tests. */
export const DOSE_LOG_ACTION_VALUES = [
  "taken",
  "skipped",
] as const;

export const ProductCategory = {
  classical: "classical",
  patent: "patent",
  rasaushadha: "rasaushadha",
  organic: "organic",
  wellness: "wellness",
} as const;

export type ProductCategory = (typeof ProductCategory)[keyof typeof ProductCategory];

/** Every member, in spec order. Useful for exhaustive UI lists and tests. */
export const PRODUCT_CATEGORY_VALUES = [
  "classical",
  "patent",
  "rasaushadha",
  "organic",
  "wellness",
] as const;

/**
 * Only ever moves on a verified Razorpay webhook (CLAUDE.md rule 4). The
 * client's success callback updates the UI, never the database.
 */
export const PaymentStatus = {
  created: "created",
  captured: "captured",
  failed: "failed",
  refunded: "refunded",
  partiallyRefunded: "partially_refunded",
} as const;

export type PaymentStatus = (typeof PaymentStatus)[keyof typeof PaymentStatus];

/** Every member, in spec order. Useful for exhaustive UI lists and tests. */
export const PAYMENT_STATUS_VALUES = [
  "created",
  "captured",
  "failed",
  "refunded",
  "partially_refunded",
] as const;

export const PaymentPurpose = {
  consultation: "consultation",
  order: "order",
} as const;

export type PaymentPurpose = (typeof PaymentPurpose)[keyof typeof PaymentPurpose];

/** Every member, in spec order. Useful for exhaustive UI lists and tests. */
export const PAYMENT_PURPOSE_VALUES = [
  "consultation",
  "order",
] as const;

/**
 * What `POST /payments/order` will actually create an order for.
 *
 * Deliberately narrower than `PaymentPurpose`, which describes a payment that
 * already exists and legitimately has both values. A store order gets its
 * Razorpay order from `POST /checkout/order`, together with the stock
 * reservation that has to happen at the same moment — so `order` was never a
 * thing this endpoint could do, and it answered 501 to anybody who tried. A
 * contract that advertises an option the server refuses is a contract that
 * lies; the honest fix is to stop advertising it.
 */
export const ConsultationPaymentPurpose = {
  consultation: "consultation",
} as const;

export type ConsultationPaymentPurpose = (typeof ConsultationPaymentPurpose)[keyof typeof ConsultationPaymentPurpose];

/** Every member, in spec order. Useful for exhaustive UI lists and tests. */
export const CONSULTATION_PAYMENT_PURPOSE_VALUES = [
  "consultation",
] as const;

export const RefundStatus = {
  pending: "pending",
  processed: "processed",
  failed: "failed",
} as const;

export type RefundStatus = (typeof RefundStatus)[keyof typeof RefundStatus];

/** Every member, in spec order. Useful for exhaustive UI lists and tests. */
export const REFUND_STATUS_VALUES = [
  "pending",
  "processed",
  "failed",
] as const;

export const RefundReason = {
  videoFailure: "video_failure",
  doctorNoShow: "doctor_no_show",
  cancelled: "cancelled",
  orderReturned: "order_returned",
  manual: "manual",
} as const;

export type RefundReason = (typeof RefundReason)[keyof typeof RefundReason];

/** Every member, in spec order. Useful for exhaustive UI lists and tests. */
export const REFUND_REASON_VALUES = [
  "video_failure",
  "doctor_no_show",
  "cancelled",
  "order_returned",
  "manual",
] as const;

export const ReviewStatus = {
  pending: "pending",
  approved: "approved",
  rejected: "rejected",
} as const;

export type ReviewStatus = (typeof ReviewStatus)[keyof typeof ReviewStatus];

/** Every member, in spec order. Useful for exhaustive UI lists and tests. */
export const REVIEW_STATUS_VALUES = [
  "pending",
  "approved",
  "rejected",
] as const;

export const DoctorSort = {
  rating: "rating",
  feeAsc: "fee_asc",
  feeDesc: "fee_desc",
  experience: "experience",
} as const;

export type DoctorSort = (typeof DoctorSort)[keyof typeof DoctorSort];

/** Every member, in spec order. Useful for exhaustive UI lists and tests. */
export const DOCTOR_SORT_VALUES = [
  "rating",
  "fee_asc",
  "fee_desc",
  "experience",
] as const;

export const ProductSort = {
  relevance: "relevance",
  priceAsc: "price_asc",
  priceDesc: "price_desc",
  newest: "newest",
  rating: "rating",
} as const;

export type ProductSort = (typeof ProductSort)[keyof typeof ProductSort];

/** Every member, in spec order. Useful for exhaustive UI lists and tests. */
export const PRODUCT_SORT_VALUES = [
  "relevance",
  "price_asc",
  "price_desc",
  "newest",
  "rating",
] as const;

export const AnalyticsMetric = {
  revenue: "revenue",
  consultations: "consultations",
  products: "products",
  doctors: "doctors",
} as const;

export type AnalyticsMetric = (typeof AnalyticsMetric)[keyof typeof AnalyticsMetric];

/** Every member, in spec order. Useful for exhaustive UI lists and tests. */
export const ANALYTICS_METRIC_VALUES = [
  "revenue",
  "consultations",
  "products",
  "doctors",
] as const;

export const RazorpayEventType = {
  paymentCaptured: "payment.captured",
  paymentFailed: "payment.failed",
  refundProcessed: "refund.processed",
} as const;

export type RazorpayEventType = (typeof RazorpayEventType)[keyof typeof RazorpayEventType];

/** Every member, in spec order. Useful for exhaustive UI lists and tests. */
export const RAZORPAY_EVENT_TYPE_VALUES = [
  "payment.captured",
  "payment.failed",
  "refund.processed",
] as const;

export interface AddressInput {
  label: string;
  line1: string;
  line2?: string | null;
  city: string;
  state: string;
  pincode: string;
  isDefault?: boolean;
}

export interface AddressList {
  data: Address[];
}

export interface DoctorRating {
  average: number;
  count: number;
}

export interface DoctorProfile {
  id: ObjectId;
  userId: ObjectId;
  name: string;
  /**
   * AYUSH council registration number. Must be visible to the patient before
   * the consultation and printed on every prescription.
   */
  registrationNumber: string;
  registrationCouncil: string;
  qualifications: string[];
  specialisations: string[];
  languages: string[];
  experienceYears: number;
  bio?: string;
  /**
   * A short-TTL signed URL, minted per request. The stored value is an object
   * key — the bucket is private, so a permanent link would either not work or
   * would mean making the bucket public.
   */
  photoUrl?: string | null;
  city?: string;
  state?: string;
  consultationFee: Paise;
  /** Length of one consultation slot. 60 unless set otherwise. */
  slotMinutes?: number;
  verificationStatus: VerificationStatus;
  rating: DoctorRating;
  isAcceptingPatients: boolean;
  presence?: PresenceStatus;
  /**
   * Whether a profile change is awaiting review. The values above are always the
   * **approved** ones — a requested change never appears here, which is the
   * whole point of the workflow.
   */
  hasPendingChange?: boolean;
}

export interface CurrentUser {
  user: User;
  doctorProfile?: DoctorProfile;
}

export interface UpdateProfileRequest {
  name?: string;
  email?: string | null;
  gender?: Gender;
  dateOfBirth?: string | null;
  preferredLanguage?: string;
  timezone?: string;
  occupation?: string | null;
  allergies?: string[];
}

export interface CreateSessionRequest {
  firebaseIdToken: string;
  /** DPDP consent, required on first sign-in. */
  consent?: boolean;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  email: string;
  password: string;
  /** DPDP consent, required at registration. */
  consent: boolean;
}

export const PayoutDetailsMethod = {
  upi: "upi",
  bank: "bank",
} as const;

export type PayoutDetailsMethod = (typeof PayoutDetailsMethod)[keyof typeof PayoutDetailsMethod];

/** Every member, in spec order. Useful for exhaustive UI lists and tests. */
export const PAYOUT_DETAILS_METHOD_VALUES = [
  "upi",
  "bank",
] as const;

/**
 * Only what a manual transfer actually needs. No PAN, no cancelled cheque, no
 * statements — data nobody uses is data that can only leak.
 */
export interface PayoutDetailsInput {
  method: PayoutDetailsMethod;
  upiId?: string;
  accountHolderName?: string;
  accountNumber?: string;
  ifsc?: string;
  bankName?: string;
}

export interface DoctorDocumentInput {
  objectKey: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  label?: string;
}

export interface RegisterDoctorRequest {
  email: string;
  password: string;
  consent: boolean;
  name: string;
  phone: string;
  qualifications?: string[];
  specialisations: string[];
  languages: string[];
  experienceYears?: number;
  city?: string;
  state?: string;
  consultationFee: Paise;
  /** Short practice bio shown on the public profile after verification. */
  bio?: string;
  payoutDetails: PayoutDetailsInput;
  /** Agreement to the platform terms. Required alongside privacy consent. */
  termsAccepted: boolean;
  /**
   * Profile photo — a private storage object key, or an absolute CDN URL under
   * `dheergayush/doctor-photos`.
   */
  photoObjectKey?: string;
  /** Verification papers (degree, ID). Stored under `dheergayush/doctor-documents` or the application storage prefix. */
  documents?: DoctorDocumentInput[];
}

export interface RegisterDoctorResponse {
  user: User;
  verificationStatus: VerificationStatus;
}

export interface RefreshRequest {
  refreshToken: string;
}

export interface LogoutRequest {
  refreshToken?: string;
  deviceToken?: string;
}

export interface SessionResponse {
  accessToken: string;
  refreshToken: string;
  /** Access token lifetime in seconds. 15 minutes. */
  expiresIn: number;
  user: User;
}

export interface DeviceTokenInput {
  token: string;
  platform: DevicePlatform;
}

export interface StartOtpRequest {
  /** E.164, Indian mobile. Redacted from every log line (rule 8). */
  phone: string;
}

export interface StartOtpResponse {
  /** Attempts left in the current window, after counting this one. */
  remainingAttempts: number;
  /** How long the window lasts. The client shows this on a 429. */
  windowSeconds: number;
}

/**
 * Decides the object-key prefix and the MIME/size allowlist. The server picks
 * both — a client cannot widen either.
 */
export const UploadPurpose = {
  medicalReport: "medical_report",
  prescriptionScan: "prescription_scan",
  doctorPhoto: "doctor_photo",
  productImage: "product_image",
  doctorDocument: "doctor_document",
  bannerImage: "banner_image",
  landingMedia: "landing_media",
  doctorApplicationPhoto: "doctor_application_photo",
  doctorApplicationDocument: "doctor_application_document",
} as const;

export type UploadPurpose = (typeof UploadPurpose)[keyof typeof UploadPurpose];

/** Every member, in spec order. Useful for exhaustive UI lists and tests. */
export const UPLOAD_PURPOSE_VALUES = [
  "medical_report",
  "prescription_scan",
  "doctor_photo",
  "product_image",
  "doctor_document",
  "banner_image",
  "landing_media",
  "doctor_application_photo",
  "doctor_application_document",
] as const;

export interface SignUploadRequest {
  purpose: UploadPurpose;
  fileName: string;
  contentType: string;
  sizeBytes: number;
}

/** Upload purposes allowed on the unauthenticated application form. */
export const ApplicationUploadPurpose = {
  doctorApplicationPhoto: "doctor_application_photo",
  doctorApplicationDocument: "doctor_application_document",
} as const;

export type ApplicationUploadPurpose = (typeof ApplicationUploadPurpose)[keyof typeof ApplicationUploadPurpose];

/** Every member, in spec order. Useful for exhaustive UI lists and tests. */
export const APPLICATION_UPLOAD_PURPOSE_VALUES = [
  "doctor_application_photo",
  "doctor_application_document",
] as const;

/**
 * Unauthenticated upload for the practitioner application form. Only the two
 * `doctor_application_*` purposes are accepted.
 */
export interface SignApplicationUploadRequest {
  purpose: ApplicationUploadPurpose;
  fileName: string;
  contentType: string;
  sizeBytes: number;
}

export interface SignedUpload {
  /** PUT the bytes here with the same Content-Type. Single use. */
  uploadUrl: string;
  /** Send this back on the record the file belongs to. */
  objectKey: string;
  expiresAt: string;
  maxSizeBytes: number;
}

export interface DoctorList {
  data: DoctorProfile[];
  meta: PaginationMeta;
}

export interface AvailabilitySlot {
  start: string;
  end: string;
}

export interface WeeklyAvailability {
  dayOfWeek: number;
  slots: AvailabilitySlot[];
}

export interface AvailabilityOverride {
  date: string;
  isUnavailable: boolean;
  slots?: AvailabilitySlot[];
}

export interface DoctorAvailability {
  doctorId: ObjectId;
  timezone: string;
  weekly: WeeklyAvailability[];
  overrides: AvailabilityOverride[];
}

export interface DoctorAvailabilityInput {
  timezone?: string;
  weekly: WeeklyAvailability[];
  overrides?: AvailabilityOverride[];
}

export interface DoctorPresence {
  doctorId: ObjectId;
  status: PresenceStatus;
  manualOverride?: PresenceStatus;
  lastHeartbeatAt?: string | null;
}

/**
 * Sets the doctor's manual override. **Omit `manualOverride` to clear it** and
 * hand the decision back to the published schedule and the heartbeat.
 *
 * Optional rather than required on purpose: without a way to clear it, the
 * toggle is a one-way door. A doctor who marks themselves Busy for an hour has
 * no route back to "follow my hours", and `manualOverride: 'available'` is not
 * the same thing — it means "always available", including at 3am.
 */
export interface PresenceUpdateRequest {
  manualOverride?: PresenceStatus;
}

/**
 * The edits a practitioner may make that take effect **immediately**.
 *
 * Deliberately narrow. Anything a patient uses to choose a Vaidya — name,
 * specialisations, qualifications, registration number, photo, fee, location — is
 * not here; it goes through `POST /doctors/me/profile-changes` and waits for an
 * admin. What remains is operational: how they describe themselves in prose, which
 * languages they speak, and whether they are taking new patients.
 *
 * `bio` and `languages` are reviewable-adjacent but not gated, and that is a
 * judgement rather than an oversight: neither is a verifiable claim about
 * credentials, and putting a queue in front of "I am on holiday next week" turns
 * the workflow into something practitioners route around.
 */
export interface UpdateDoctorProfileRequest {
  bio?: string;
  languages?: string[];
  isAcceptingPatients?: boolean;
}

export interface AvailableSlot {
  startsAt: string;
  endsAt: string;
}

/**
 * A verification document — a degree certificate, a council registration, an
 * identity paper. **Never returned on a public or practitioner-facing payload.**
 * Only `GET /admin/doctors/{doctorId}` carries these, and only as short-TTL signed
 * URLs minted after the caller has been checked.
 */
export interface DoctorDocument {
  /** Storage key. Present on admin reads only; never public. */
  objectKey?: string;
  /** Short-TTL signed URL. Minted per request, never stored. */
  url?: string | null;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  label?: string | null;
  uploadedAt: string;
}

export const DoctorProfileChangeStatus = {
  pending: "pending",
  approved: "approved",
  rejected: "rejected",
} as const;

export type DoctorProfileChangeStatus = (typeof DoctorProfileChangeStatus)[keyof typeof DoctorProfileChangeStatus];

/** Every member, in spec order. Useful for exhaustive UI lists and tests. */
export const DOCTOR_PROFILE_CHANGE_STATUS_VALUES = [
  "pending",
  "approved",
  "rejected",
] as const;

/**
 * The reviewable half of a practitioner's profile. Every field is optional: a
 * change request carries only what is being changed, and the same shape is used
 * for the approved values it is being compared against, so an admin sees a true
 * field-by-field diff rather than two whole profiles.
 */
export interface DoctorProfileChangeFields {
  name?: string;
  specialisations?: string[];
  qualifications?: string[];
  registrationNumber?: string;
  registrationCouncil?: string;
  city?: string;
  state?: string;
  experienceYears?: number;
  consultationFee?: Paise;
  photoObjectKey?: string;
  documents?: DoctorDocumentInput[];
}

export interface DoctorProfileChange {
  id: ObjectId;
  doctorId: ObjectId;
  doctorName: string;
  status: DoctorProfileChangeStatus;
  requested: DoctorProfileChangeFields;
  /**
   * The approved values **as they were when the change was submitted**. Frozen
   * rather than read live, so the diff an admin approves is the diff the
   * practitioner saw.
   */
  current: DoctorProfileChangeFields;
  reviewerNote?: string | null;
  reviewedAt?: string | null;
  createdAt: string;
}

export interface DoctorProfileChangeList {
  data: DoctorProfileChange[];
  meta: PaginationMeta;
}

/**
 * A rejection note is strongly advised and not enforced — a practitioner told
 * only "rejected" has nothing to correct, but an admin blocked by a required field
 * writes "no" and moves on, which is worse.
 */
export interface ReviewProfileChangeRequest {
  note?: string;
}

/**
 * The masked form, and the **only** shape a practitioner or a listing ever sees.
 * `last4` is stored in plaintext beside the sealed fields precisely so a screen can
 * say "•••• 4471" without decrypting anything — which keeps the audited reveal a
 * deliberate act rather than something every page does by accident.
 */
export interface PayoutDetailsSummary {
  configured: boolean;
  method?: PayoutDetailsMethod;
  last4?: string | null;
  bankName?: string | null;
  updatedAt?: string | null;
}

/**
 * Decrypted. Returned by exactly one endpoint —
 * `GET /admin/doctors/{doctorId}/payout-details` — which writes an audit row
 * before it answers. Reading somebody's bank account leaves a trace.
 */
export interface PayoutDetailsFull {
  method: PayoutDetailsMethod;
  upiId?: string | null;
  accountHolderName?: string | null;
  accountNumber?: string | null;
  ifsc?: string | null;
  bankName?: string | null;
  updatedAt: string;
}

/**
 * Both consents a practitioner gives, each with its version.
 *
 * Distinct from `ConsentRecord`, which records the single DPDP privacy consent
 * every user gives and is already carried on the data export. A practitioner
 * agrees to two separate things — the privacy notice and the terms of engagement —
 * and DPDP wants consent demonstrable, which means knowing *to what*, not just
 * that a box was ticked.
 */
export interface DoctorConsentRecord {
  privacyAcceptedAt?: string | null;
  privacyVersion?: string | null;
  termsAcceptedAt?: string | null;
  termsVersion?: string | null;
}

/** Everything an admin needs to verify a registration, in one payload. */
export interface AdminDoctorDetail {
  doctor: DoctorProfile;
  email: string | null;
  phone?: string | null;
  documents: DoctorDocument[];
  payoutDetails: PayoutDetailsSummary;
  consents: DoctorConsentRecord;
  availability?: DoctorAvailability;
  verificationNote?: string | null;
  pendingChange?: DoctorProfileChange;
}

/**
 * The profile and the next available slots. **Reviews are not here** — they are
 * paginated at `GET /doctors/{doctorId}/reviews`, and embedding them created a
 * module cycle on the server. The profile page fetches both in parallel.
 */
export interface PublicDoctorDetail {
  doctor: DoctorProfile;
  nextSlots: AvailableSlot[];
}

/**
 * The practitioner's landing figures. Every money field is **net of the platform
 * commission except the two named `gross`**, because "what did I earn today" and
 * "what did the patient pay" are different questions and a screen that answers one
 * while looking like the other is how a payout dispute starts.
 *
 * "Today" and "this month" are Indian calendar periods, not rolling windows —
 * everyone reading this screen is in one timezone and a figure that resets at
 * 05:30 is a figure nobody trusts.
 */
export interface DoctorDashboard {
  todayConsultations: number;
  completedToday: number;
  grossToday: Paise;
  earningsToday: Paise;
  monthGross: Paise;
  monthEarnings: Paise;
  pendingPayout: Paise;
  paidToDate: Paise;
  ringing: Consultation[];
}

/**
 * Where a single consultation's earnings have got to. `unpaid` means it has not
 * been included in any payout batch yet — it is the practitioner's pending
 * balance, not a problem.
 */
export const EarningsPayoutStatus = {
  unpaid: "unpaid",
  pending: "pending",
  processing: "processing",
  paid: "paid",
  cancelled: "cancelled",
} as const;

export type EarningsPayoutStatus = (typeof EarningsPayoutStatus)[keyof typeof EarningsPayoutStatus];

/** Every member, in spec order. Useful for exhaustive UI lists and tests. */
export const EARNINGS_PAYOUT_STATUS_VALUES = [
  "unpaid",
  "pending",
  "processing",
  "paid",
  "cancelled",
] as const;

/**
 * One completed, paid, unrefunded consultation and what it earned.
 *
 * `commissionBps` is the rate that consultation was **settled at**, not the rate
 * in force today. A platform that changed its cut last week must not restate what
 * a practitioner earned last month, which is why the rate is stamped onto the
 * consultation at completion rather than read live.
 */
export interface EarningsLine {
  consultationId: ObjectId;
  at: string;
  patientName?: string;
  gross: Paise;
  commission: Paise;
  net: Paise;
  commissionBps: Bps;
  payoutStatus: EarningsPayoutStatus;
  payoutId?: ObjectId;
}

/**
 * Free follow-ups are counted and never valued. They earn nothing by design, and
 * folding them into the consultation count without saying so would make a
 * practitioner's average-per-consultation look like a pay cut.
 */
export interface EarningsSummary {
  consultations: number;
  freeFollowUps: number;
  gross: Paise;
  commission: Paise;
  net: Paise;
  pendingPayout: Paise;
  paidOut: Paise;
}

/** One day or one month of the range, for the chart. */
export interface EarningsBucket {
  label: string;
  gross: Paise;
  commission: Paise;
  net: Paise;
  consultations: number;
}

export interface EarningsReport {
  from: string;
  to: string;
  summary: EarningsSummary;
  buckets: EarningsBucket[];
  lines: EarningsLine[];
}

/**
 * `paid` records that the company transferred the money by whatever means it
 * actually uses. **Nothing in this platform moves money to a practitioner** — a
 * payout row is a record of an external transfer, not an instruction to make one.
 */
export const PayoutStatus = {
  pending: "pending",
  processing: "processing",
  paid: "paid",
  cancelled: "cancelled",
} as const;

export type PayoutStatus = (typeof PayoutStatus)[keyof typeof PayoutStatus];

/** Every member, in spec order. Useful for exhaustive UI lists and tests. */
export const PAYOUT_STATUS_VALUES = [
  "pending",
  "processing",
  "paid",
  "cancelled",
] as const;

export const PayoutMethod = {
  bankTransfer: "bank_transfer",
  upi: "upi",
  cheque: "cheque",
  cash: "cash",
  other: "other",
} as const;

export type PayoutMethod = (typeof PayoutMethod)[keyof typeof PayoutMethod];

/** Every member, in spec order. Useful for exhaustive UI lists and tests. */
export const PAYOUT_METHOD_VALUES = [
  "bank_transfer",
  "upi",
  "cheque",
  "cash",
  "other",
] as const;

export interface DoctorPayout {
  id: ObjectId;
  doctorId: ObjectId;
  doctorName: string;
  periodFrom: string;
  periodTo: string;
  consultationCount: number;
  gross: Paise;
  commission: Paise;
  net: Paise;
  status: PayoutStatus;
  method?: PayoutMethod;
  reference?: string | null;
  notes?: string | null;
  paidAt?: string | null;
  createdAt: string;
}

export interface DoctorPayoutList {
  data: DoctorPayout[];
  meta: PaginationMeta;
}

/**
 * Gathers every completed, paid, unrefunded consultation in the window that is
 * not already in a payout, and records the batch. An empty window is refused
 * rather than creating a zero payout, which would be a row nobody can explain.
 */
export interface CreatePayoutRequest {
  doctorId: ObjectId;
  from: string;
  to: string;
  notes?: string;
}

/**
 * `status` moves the batch along. `paidAt` is set by the server when the status
 * becomes `paid` and is not accepted here — a payout date typed by hand drifts
 * from the transfer it records.
 */
export interface UpdatePayoutRequest {
  status?: PayoutStatus;
  method?: PayoutMethod;
  reference?: string;
  notes?: string;
}

export interface PayoutSummaryRow {
  doctorId: ObjectId;
  doctorName: string;
  consultations: number;
  gross: Paise;
  commission: Paise;
  net: Paise;
  pendingPayout: Paise;
  paidOut: Paise;
}

export interface PayoutSummary {
  data: PayoutSummaryRow[];
}

export interface ConsultationList {
  data: Consultation[];
  meta: PaginationMeta;
}

export interface EligibilityRequest {
  doctorId: ObjectId;
}

export interface EligibilityResponse {
  canBookFree: boolean;
  planId?: ObjectId;
  remainingCalls?: number;
  fee: Paise;
}

export interface CreateConsultationRequest {
  doctorId: ObjectId;
  symptoms: string;
  reportIds?: ObjectId[];
  useFollowUpPlan?: boolean;
  scheduledAt?: string | null;
}

export interface RejectConsultationRequest {
  reason?: string;
}

export interface CancelConsultationRequest {
  reason?: string;
}

export interface ReportFailureRequest {
  reason: ConsultationFailureReason;
  detail?: string;
}

export interface JoinResponse {
  /** Equals `agoraChannel(consultationId)`. */
  channel: string;
  token: string;
  /**
   * `agoraUid(userId)` — SHA-256 of the user id, first 4 bytes as a big-endian
   * uint32, clamped to 1..2^31-1. Both languages must agree exactly; a
   * mismatch puts the two participants in different rooms, silently.
   */
  uid: number;
  expiresAt: string;
  appId: string;
}

export interface Diagnosis {
  name: string;
  code?: string | null;
}

export interface ConsultationNotes {
  consultationId: ObjectId;
  doctorId: ObjectId;
  chiefComplaint?: string;
  findings?: string;
  diagnosis?: Diagnosis[];
  /** Ayurvedic constitution. */
  prakriti?: string | null;
  notes?: string;
  updatedAt?: string;
}

export interface ConsultationNotesInput {
  chiefComplaint?: string;
  findings?: string;
  diagnosis?: Diagnosis[];
  prakriti?: string | null;
  notes?: string;
}

export interface DiagnosisHistoryEntry {
  consultationId: ObjectId;
  at: string;
  doctorName?: string;
  diagnosis: Diagnosis[];
}

export interface DiagnosisHistoryList {
  data: DiagnosisHistoryEntry[];
}

export interface PrescriptionList {
  data: Prescription[];
  meta: PaginationMeta;
}

export interface CreatePrescriptionRequest {
  medicines: PrescriptionMedicine[];
  advice?: string;
  dietAdvice?: string;
  followUpAfterDays?: number | null;
  supersedesId?: ObjectId;
}

/**
 * For a handwritten script the Vaidya photographed. `objectKey` comes from
 * `POST /uploads/sign` — not a URL, because a client-supplied URL is a client
 * pointing the record at a file of its choosing.
 */
export interface UploadPrescriptionRequest {
  objectKey: string;
  advice?: string;
}

export interface RegisterReportRequest {
  /**
   * From `POST /uploads/sign`. The server checks it sits under the prefix that
   * purpose owns *and* under the caller's own folder, so a key naming another
   * patient's report cannot be adopted.
   */
  objectKey: string;
  fileName: string;
  consultationId?: ObjectId;
}

export interface MedicalReportList {
  data: MedicalReport[];
}

export interface FollowUpPlan {
  id: ObjectId;
  patientId: ObjectId;
  doctorId: ObjectId;
  doctorName?: string;
  sourceConsultationId: ObjectId;
  totalFreeCalls: number;
  /**
   * Incremented inside the same transaction that creates the follow-up
   * consultation. Never incremented optimistically from a client.
   */
  usedFreeCalls: number;
  expiresAt: string;
  status: FollowUpPlanStatus;
}

export interface FollowUpPlanList {
  data: FollowUpPlan[];
}

export interface MedicineReminderList {
  data: MedicineReminder[];
  meta: PaginationMeta;
}

export interface CreateMedicineReminderRequest {
  prescriptionId?: ObjectId;
  /**
   * Index into `prescription.medicines`. Required when `prescriptionId` is
   * given and rejected without it — the pair identifies one medicine and half of
   * it identifies nothing.
   */
  medicineIndex?: number | null;
  /** Required for a standalone reminder; ignored when a prescription is named. */
  medicineName?: string;
  times: string[];
  timezone?: string;
  daysOfWeek?: number[];
  startsOn: string;
  endsOn?: string | null;
}

/**
 * The patchable subset — the schedule and nothing else. `source`, `snapshot` and
 * `prescriptionId` are absent by design, so a reminder cannot be rewritten into a
 * different reminder.
 */
export interface MedicineReminderInput {
  times?: string[];
  timezone?: string;
  daysOfWeek?: number[];
  startsOn?: string;
  endsOn?: string | null;
}

export interface DoseLogList {
  data: DoseLog[];
  meta: PaginationMeta;
}

export interface LogDoseRequest {
  action: DoseLogAction;
}

export interface AdherenceSummary {
  from: string;
  to: string;
  taken: number;
  skipped: number;
  missed: number;
  /**
   * Not yet due. Excluded from the denominator — a dose whose moment has not
   * arrived is not one that was failed.
   */
  pending: number;
  /**
   * `taken` over `taken + skipped + missed`, rounded. **Null when that
   * denominator is zero**, rather than 0 or 100: showing 0% to somebody who
   * started this morning is a number they will never trust again.
   */
  adherencePercent?: number | null;
  /**
   * Consecutive whole days, counting back from yesterday, in which every dose
   * that came due was taken. Yesterday rather than today, so a day still in
   * progress never breaks a streak.
   */
  streakDays: number;
}

export interface Product {
  id: ObjectId;
  slug: string;
  name: string;
  brand: string;
  category: ProductCategory;
  subcategory?: string | null;
  sku: string;
  form: ProductForm;
  description?: string;
  indications?: string[];
  ingredients?: string[];
  mrp: Paise;
  price: Paise;
  /** Percent — 5, 12 or 18. */
  gstRate: number;
  hsnCode?: string | null;
  stock: number;
  lowStockThreshold?: number;
  images?: string[];
  requiresPrescription: boolean;
  isActive: boolean;
  rating?: DoctorRating;
}

export interface ProductList {
  data: Product[];
  meta: PaginationMeta;
}

export interface ProductInput {
  name: string;
  brand: string;
  category: ProductCategory;
  subcategory?: string | null;
  sku: string;
  form: ProductForm;
  description?: string;
  indications?: string[];
  ingredients?: string[];
  mrp: Paise;
  price: Paise;
  gstRate: 5 | 12 | 18;
  hsnCode?: string | null;
  lowStockThreshold?: number;
  images?: string[];
  requiresPrescription?: boolean;
  isActive?: boolean;
}

export interface StockAdjustmentRequest {
  /** Signed. Audited like every other mutation (spec P7). */
  delta: number;
  note: string;
}

export interface FacetEntry {
  value: string;
  count: number;
}

export interface FacetList {
  data: FacetEntry[];
}

export interface CartItem {
  productId: ObjectId;
  name: string;
  slug: string;
  image?: string | null;
  quantity: number;
  unitPrice: Paise;
  lineTotal: Paise;
  gstRate?: number;
  inStock: boolean;
  requiresPrescription: boolean;
  prescriptionSatisfied?: boolean;
}

export interface Cart {
  items: CartItem[];
  subtotal: Paise;
  prescriptionId?: ObjectId;
  updatedAt?: string;
}

export interface CartItemInput {
  productId: ObjectId;
  quantity: number;
}

export interface CartItemQuantityInput {
  quantity: number;
}

export interface CheckoutQuoteRequest {
  addressId: ObjectId;
}

export interface CheckoutQuote {
  amounts: OrderAmounts;
  freeDeliveryThreshold: Paise;
  /** Items that cannot be ordered — out of stock or prescription-gated. */
  blockedItems?: CartItem[];
}

export interface CheckoutOrderRequest {
  addressId: ObjectId;
  prescriptionId?: ObjectId;
}

export interface PaymentOrderResponse {
  razorpayOrderId: string;
  amount: Paise;
  currency: string;
  /** Publishable key for the client SDK. Never the secret. */
  keyId: string;
  /**
   * True when the order was minted by the local payment sandbox rather than
   * Razorpay. The client must not open Checkout for these orders.
   */
  sandbox: boolean;
}

export interface CheckoutOrderResponse {
  order: Order;
  payment: PaymentOrderResponse;
}

export interface OrderList {
  data: Order[];
  meta: PaginationMeta;
}

export interface CancelOrderRequest {
  reason?: string;
}

export interface UpdateOrderStatusRequest {
  status: OrderStatus;
  note?: string;
  partner?: string;
  awb?: string;
  trackingUrl?: string;
  estimatedAt?: string;
}

export interface CreatePaymentOrderRequest {
  purpose: ConsultationPaymentPurpose;
  refId: ObjectId;
}

export interface VerifyPaymentRequest {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
}

export interface SimulateSandboxPaymentCaptureRequest {
  razorpayOrderId: string;
}

export interface VerifyPaymentResponse {
  signatureValid: boolean;
  status: PaymentStatus;
  /**
   * True when the signature checks out but the webhook has not landed yet.
   * The client shows "confirming payment" and polls; it does not assume paid.
   */
  awaitingWebhook?: boolean;
}

export interface Payment {
  id: ObjectId;
  purpose: PaymentPurpose;
  userId: ObjectId;
  consultationId?: ObjectId;
  orderId?: ObjectId;
  amount: Paise;
  currency: string;
  razorpayOrderId: string;
  razorpayPaymentId?: string | null;
  status: PaymentStatus;
  method?: string | null;
  createdAt?: string;
}

/**
 * Only the envelope is modelled — the payload is passed through to the Razorpay
 * SDK types on the server. Both clients need the event names, not the payload.
 */
export interface RazorpayWebhookEvent {
  event: RazorpayEventType;
  payload?: Record<string, unknown>;
}

export interface Refund {
  id: ObjectId;
  paymentId: ObjectId;
  consultationId?: ObjectId;
  orderId?: ObjectId;
  amount: Paise;
  reason: RefundReason;
  razorpayRefundId?: string | null;
  status: RefundStatus;
  createdAt?: string;
}

export interface CreateRefundRequest {
  paymentId: ObjectId;
  amount: Paise;
  reason: RefundReason;
  note?: string;
}

export interface Review {
  id: ObjectId;
  doctorId: ObjectId;
  patientId?: ObjectId;
  patientName?: string;
  consultationId: ObjectId;
  rating: number;
  text?: string;
  status: ReviewStatus;
  createdAt: string;
}

export interface ReviewList {
  data: Review[];
  meta: PaginationMeta;
}

export interface CreateReviewRequest {
  rating: number;
  text?: string;
}

export interface ModerateReviewRequest {
  status: ReviewStatus;
  note?: string;
}

export interface NotificationList {
  data: Notification[];
  meta: PaginationMeta;
  /** The badge count, so a client need not fetch every page to know it. */
  unread?: number;
}

/** Omit `notificationId` to mark everything read. */
export interface MarkReadRequest {
  notificationId?: ObjectId;
}

export interface NotificationPreferences {
  /**
   * Notification type → the channels it may use. A type that is absent uses
   * its defaults. Transactional types appear here read-only: they are listed
   * so a client can show them greyed out rather than hiding the fact that they
   * are sent at all.
   */
  preferences: Record<string, unknown>;
}

export interface NotificationPreferenceInput {
  type: string;
  channels: NotificationChannel[];
}

export interface AuditLog {
  id: ObjectId;
  actorId?: ObjectId;
  actorRole: string;
  /** e.g. prescription.issued, fee.approved, refund.initiated */
  action: string;
  entityType: string;
  entityId: ObjectId;
  createdAt: string;
}

export interface AuditLogList {
  data: AuditLog[];
  meta: PaginationMeta;
}

export interface PublicSettings {
  supportPhone: string;
  supportEmail: string;
  deliveryFee: Paise;
  freeDeliveryThreshold: Paise;
  /** Shown in the booking flow, not only the footer (spec Section 8). */
  emergencyDisclaimer: string;
}

export interface Settings {
  supportPhone: string;
  supportEmail: string;
  deliveryFee: Paise;
  freeDeliveryThreshold: Paise;
  emergencyDisclaimer: string;
  followUpPlanDays: number;
  followUpFreeCalls: number;
  consultationTimeoutSeconds: number;
  platformCommissionBps: Bps;
}

/**
 * Every field an admin may change. **`emergencyDisclaimer` is deliberately absent**
 * — it is regulatory copy under the Telemedicine Practice Guidelines 2020, it is
 * translated with the rest of the UI, and softening it should be a reviewed code
 * change rather than a text box. It is returned by `Settings` so both clients show
 * one wording; it is not accepted here.
 */
export interface SettingsInput {
  supportPhone?: string;
  supportEmail?: string;
  deliveryFee?: Paise;
  freeDeliveryThreshold?: Paise;
  followUpPlanDays?: number;
  followUpFreeCalls?: number;
  consultationTimeoutSeconds?: number;
  platformCommissionBps?: Bps;
}

export interface AdminDashboard {
  consultationsToday: number;
  ordersToday: number;
  revenueToday: Paise;
  pendingVerifications: number;
  lowStockCount: number;
  stuckConsultations?: number;
}

export interface AdminCreateDoctorRequest {
  name: string;
  phone: string;
  email?: string;
  registrationNumber: string;
  registrationCouncil: string;
  qualifications?: string[];
  specialisations?: string[];
  languages?: string[];
  experienceYears?: number;
  city?: string;
  state?: string;
  consultationFee: Paise;
}

export interface AdminUpdateDoctorRequest {
  verificationStatus?: VerificationStatus;
  note?: string;
  userStatus?: UserStatus;
  /** Set when verifying an application that had no AYUSH number yet. */
  registrationNumber?: string;
  registrationCouncil?: string;
}

export interface AdminNoteRequest {
  note?: string;
}

export interface AnalyticsPoint {
  label: string;
  value: number;
}

export interface AnalyticsReport {
  metric: AnalyticsMetric;
  total: number;
  series: AnalyticsPoint[];
}

export interface PatientDemographics {
  patientId: ObjectId;
  name: string;
  age?: number | null;
  gender?: Gender;
  /**
   * Present only for the treating practitioner on a live or completed
   * consultation. Absent from the patient list, where it would be a directory.
   */
  phone?: string | null;
  occupation?: string | null;
  allergies: string[];
}

export interface PatientHistoryDiagnosis {
  name: string;
  code?: string | null;
}

export interface PatientHistoryConsultation {
  id: ObjectId;
  at: string;
  status: ConsultationStatus;
  type: ConsultationType;
  doctorName: string;
  /**
   * Whether this consultation was the viewing practitioner's own. Attribution
   * matters clinically — a Vaidya reading a colleague's diagnosis may want to
   * ring them about it — and it is what makes cross-doctor history defensible
   * rather than anonymous.
   */
  mine: boolean;
  chiefComplaint?: string | null;
  findings?: string | null;
  prakriti?: string | null;
  notes?: string | null;
  diagnoses: PatientHistoryDiagnosis[];
}

export interface PatientHistoryPrescription {
  id: ObjectId;
  at: string;
  doctorName: string;
  mine: boolean;
  consultationId?: ObjectId;
  superseded?: boolean;
  advice?: string | null;
  medicines: PrescriptionMedicine[];
}

export interface PatientContextTotals {
  consultations: number;
  withMe: number;
  prescriptions: number;
  firstSeenAt?: string | null;
  lastSeenAt?: string | null;
}

export interface PatientContext {
  patient: PatientDemographics;
  consultations: PatientHistoryConsultation[];
  prescriptions: PatientHistoryPrescription[];
  reports: MedicalReport[];
  totals: PatientContextTotals;
}

export interface DoctorPatientSummary {
  patientId: ObjectId;
  name: string;
  age?: number | null;
  gender?: Gender;
  consultations: number;
  lastConsultationAt: string;
  lastConsultationId?: ObjectId;
  lastDiagnosis?: string | null;
  prescriptions?: number;
}

export interface DoctorPatientList {
  data: DoctorPatientSummary[];
  meta: PaginationMeta;
}

/**
 * One prescribed medicine, priced live against today's catalogue. A medicine we do
 * not stock is returned with `available: false` rather than omitted — the patient
 * needs to see the whole prescription, and silently dropping a line would make the
 * buy screen disagree with the document their Vaidya wrote.
 */
export interface PurchasableMedicine {
  name: string;
  productId?: ObjectId;
  slug?: string | null;
  image?: string | null;
  dosage?: string | null;
  timing?: string | null;
  durationDays?: number | null;
  quantity: number;
  unitPrice?: Paise;
  mrp?: Paise;
  lineTotal?: Paise;
  stock?: number | null;
  inStock: boolean;
  /** Whether we sell it at all. False for a medicine outside our catalogue. */
  available: boolean;
  requiresPrescription: boolean;
}

export interface PurchasablePrescription {
  prescriptionId: ObjectId;
  /**
   * A later correction replaced this prescription. Dispensing against a
   * superseded one is dispensing the wrong dose, so the buy actions are refused.
   */
  superseded?: boolean;
  items: PurchasableMedicine[];
  purchasableTotal: Paise;
  anyPurchasable: boolean;
}

export const FranchiseStatus = {
  active: "active",
  inactive: "inactive",
} as const;

export type FranchiseStatus = (typeof FranchiseStatus)[keyof typeof FranchiseStatus];

/** Every member, in spec order. Useful for exhaustive UI lists and tests. */
export const FRANCHISE_STATUS_VALUES = [
  "active",
  "inactive",
] as const;

/**
 * An admin-managed directory record. Franchises do **not** own doctors, hold
 * revenue, fulfil orders, or have logins in this phase — deliberately, so the
 * hierarchy can be established before any business logic is hung off it.
 */
export interface Franchise {
  id: ObjectId;
  name: string;
  code?: string | null;
  state: string;
  district: string;
  addressLine1?: string | null;
  addressLine2?: string | null;
  city?: string | null;
  pincode?: string | null;
  contactPerson?: string | null;
  contactPhone?: string | null;
  contactEmail?: string | null;
  registrationNumber?: string | null;
  notes?: string | null;
  status: FranchiseStatus;
  createdAt: string;
}

export interface FranchiseList {
  data: Franchise[];
  meta: PaginationMeta;
}

export interface FranchiseInput {
  name: string;
  code?: string;
  state: string;
  district: string;
  addressLine1?: string;
  addressLine2?: string;
  city?: string;
  pincode?: string;
  contactPerson?: string;
  contactPhone?: string;
  contactEmail?: string;
  registrationNumber?: string;
  notes?: string;
  status?: FranchiseStatus;
}

/** The values actually present, so a filter cannot promise an empty page. */
export interface FranchiseFacets {
  states: string[];
  districts: string[];
}

export interface LandingBanner {
  id: ObjectId;
  title: string;
  subtitle?: string | null;
  description?: string | null;
  /** Signed read URL, minted per request. The stored value is a key. */
  imageUrl?: string | null;
  imageObjectKey?: string | null;
  imageAlt?: string | null;
  ctaLabel?: string | null;
  ctaHref?: string | null;
  startsAt: string;
  endsAt?: string | null;
  isActive: boolean;
  priority: number;
  /**
   * Whether it is on the site *right now* — active, started, and not expired.
   * Computed, never stored: a cached "is live" flag would need a sweeper and
   * would be wrong between sweeps, which for a sale banner means showing an
   * expired offer.
   */
  live?: boolean;
  createdAt: string;
}

export interface LandingBannerList {
  data: LandingBanner[];
  meta: PaginationMeta;
}

export interface LandingBannerInput {
  title: string;
  subtitle?: string;
  description?: string;
  imageObjectKey?: string;
  imageAlt?: string;
  ctaLabel?: string;
  ctaHref?: string;
  startsAt: string;
  endsAt?: string;
  isActive?: boolean;
  priority?: number;
}

/**
 * A closed set. The landing page has these six configurable surfaces and adding a
 * seventh is a code change — an open-ended key would let an admin create a section
 * nothing renders, which looks like a broken save.
 */
export const LandingSectionKey = {
  hero: "hero",
  about: "about",
  essentialConsult: "essential_consult",
  essentialPrescription: "essential_prescription",
  essentialMedicines: "essential_medicines",
  closing: "closing",
} as const;

export type LandingSectionKey = (typeof LandingSectionKey)[keyof typeof LandingSectionKey];

/** Every member, in spec order. Useful for exhaustive UI lists and tests. */
export const LANDING_SECTION_KEY_VALUES = [
  "hero",
  "about",
  "essential_consult",
  "essential_prescription",
  "essential_medicines",
  "closing",
] as const;

/**
 * An **override layer**. Every field is nullable and null means "use the built-in
 * copy from the message files" — so the CMS changes what somebody wants changed
 * and leaves translation a translation job rather than a data-entry one.
 */
export interface LandingSection {
  key: LandingSectionKey;
  mediaUrl?: string | null;
  mediaObjectKey?: string | null;
  mediaAlt?: string | null;
  headline?: string | null;
  subheadline?: string | null;
  ctaLabel?: string | null;
  ctaHref?: string | null;
  updatedAt?: string | null;
}

export interface LandingSectionList {
  data: LandingSection[];
}

export interface LandingSectionInput {
  mediaObjectKey?: string | null;
  mediaAlt?: string | null;
  headline?: string | null;
  subheadline?: string | null;
  ctaLabel?: string | null;
  ctaHref?: string | null;
}

/**
 * Both halves in one cacheable call. The landing page is the most-hit page on the
 * site and two round trips for content that changes twice a month would be waste.
 */
export interface LandingContent {
  sections: LandingSection[];
  banners: LandingBanner[];
}

export interface PresenceHeartbeatEvent {
  at?: string;
}

export interface ConsultationWatchEvent {
  consultationId: ObjectId;
}

export interface ConsultationIdEvent {
  consultationId: ObjectId;
}

export interface ConsultationRingEvent {
  consultationId: ObjectId;
  patientName: string;
  symptoms?: string;
  fee: Paise;
  expiresAt: string;
}

export interface ConsultationAcceptedEvent {
  consultationId: ObjectId;
  roomId: string;
}

export interface ConsultationRejectedEvent {
  consultationId: ObjectId;
  reason?: string | null;
}

export interface ConsultationCancelledEvent {
  consultationId: ObjectId;
  by: CancelledBy;
}

export interface ConsultationParticipantEvent {
  consultationId: ObjectId;
  role: UserRole;
}

export interface PresenceUpdateEvent {
  doctorId: ObjectId;
  status: PresenceStatus;
}

export interface OrderStatusEvent {
  orderId: ObjectId;
  status: OrderStatus;
}

export interface NotificationEvent {
  notification: Notification;
}

/** Socket.io namespace. The handshake carries the same JWT as REST. */
export const SOCKET_NAMESPACE = "/rt";

/**
 * Client -> server events.
 * None of these mutate state — that is a REST call (CLAUDE.md rule 3).
 */
export const CLIENT_EVENTS = {
  /** Doctor only, every HEARTBEAT_INTERVAL_MS. */
  PRESENCE_HEARTBEAT: "presence:heartbeat",
  /** Joins the consultation room. The server validates the caller is a party. */
  CONSULTATION_WATCH: "consultation:watch",
  /** Leaves the consultation room. */
  CONSULTATION_UNWATCH: "consultation:unwatch",
} as const;

/**
 * Server -> client events.
 * Each has a REST equivalent, listed per event, so a client that missed one
 * recovers by polling (spec P3).
 */
export const SERVER_EVENTS = {
  /** REST: GET /doctors/me/consultations/ringing */
  CONSULTATION_RING: "consultation:ring",
  /** REST: GET /consultations/{id} */
  CONSULTATION_ACCEPTED: "consultation:accepted",
  /** REST: GET /consultations/{id} */
  CONSULTATION_REJECTED: "consultation:rejected",
  /** REST: GET /consultations/{id} */
  CONSULTATION_TIMEOUT: "consultation:timeout",
  /** REST: GET /consultations/{id} */
  CONSULTATION_CANCELLED: "consultation:cancelled",
  /** REST: GET /consultations/{id} */
  CONSULTATION_PARTICIPANT_JOINED: "consultation:participant_joined",
  /** REST: GET /consultations/{id} */
  CONSULTATION_PARTICIPANT_LEFT: "consultation:participant_left",
  /** REST: GET /consultations/{id} */
  CONSULTATION_COMPLETED: "consultation:completed",
  /** REST: GET /public/doctors/{id} */
  PRESENCE_UPDATE: "presence:update",
  /** REST: GET /orders/{id} */
  ORDER_STATUS: "order:status",
  /** REST: GET /me/notifications */
  NOTIFICATION_NEW: "notification:new",
} as const;

/** Payload type for each server -> client event. */
export interface ServerEventPayloads {
  "consultation:ring": ConsultationRingEvent;
  "consultation:accepted": ConsultationAcceptedEvent;
  "consultation:rejected": ConsultationRejectedEvent;
  "consultation:timeout": ConsultationIdEvent;
  "consultation:cancelled": ConsultationCancelledEvent;
  "consultation:participant_joined": ConsultationParticipantEvent;
  "consultation:participant_left": ConsultationParticipantEvent;
  "consultation:completed": ConsultationIdEvent;
  "presence:update": PresenceUpdateEvent;
  "order:status": OrderStatusEvent;
  "notification:new": NotificationEvent;
}

/** Payload type for each client -> server event. */
export interface ClientEventPayloads {
  "presence:heartbeat": PresenceHeartbeatEvent;
  "consultation:watch": ConsultationWatchEvent;
  "consultation:unwatch": ConsultationWatchEvent;
}
