/* eslint-disable */
/**
 * GENERATED FILE — DO NOT EDIT.
 *
 * Produced by `pnpm generate:clients` from packages/contracts/openapi.yaml.
 * Edit the spec and regenerate. CI regenerates and fails if this file changes,
 * which is what stops the web app and the Flutter app drifting apart (spec 6.2).
 */
import { z } from 'zod';

import type * as models from './models';

/**
 * Every DTO the API validates is defined here and nowhere else. NestJS controllers
 * use these through `ZodValidationPipe`; they do not declare a second, hand-written
 * shape with class-validator decorators (CLAUDE.md conventions).
 *
 * `Exact` below is a compile-time proof that each schema still describes the same
 * type as its generated model. If the two ever drift, `pnpm typecheck` fails here
 * rather than a client failing in production.
 */
type Exact<A, B> = [A] extends [B] ? ([B] extends [A] ? true : never) : never;

/** 24-character hexadecimal MongoDB ObjectId. */
export const objectIdSchema = z.string().regex(new RegExp("^[a-f0-9]{24}$"));

/**
 * Money, in paise. Integer everywhere — no floats in the money path
 * (CLAUDE.md rule 5). 49900 is ₹499.
 */
export const paiseSchema = z.number().int().min(0);

/**
 * Basis points — hundredths of a percent. 1500 is 15%.
 *
 * A rate is money-adjacent, so it obeys the same rule as money itself: integer,
 * never a float (CLAUDE.md rule 5). A percentage stored as `15.0` invites
 * `0.15` somewhere else and the two are indistinguishable in a JSON body until
 * somebody is paid a hundredth of what they are owed. Basis points also make
 * 12.5% representable, which a whole-number percent does not.
 */
export const bpsSchema = z.number().int().min(0).max(10000);

export const deletionRequestStatusSchema = z.enum([
  "pending",
  "completed",
  "rejected",
]);

export const deletionRequestSchema = z.object({
  id: objectIdSchema,
  status: deletionRequestStatusSchema,
  reason: z.string().nullable(),
  requestedAt: z.string().datetime({ offset: true }),
  actionedAt: z.string().datetime({ offset: true }).nullable().optional(),
  rejectionReason: z.string().nullable().optional(),
  retentionNotice: z.string(),
});

export const deletionRequestInputSchema = z.object({
  confirm: z.boolean(),
  reason: z.string().max(500).optional(),
});

/**
 * An envelope rather than a nullable body, because "no open request" is the
 * common answer and a client should not have to tell an empty response from a
 * failed one. `request` is simply absent when there is none — the same way
 * `Order.delivery` is absent before a parcel is booked.
 */
export const deletionRequestEnvelopeSchema = z.object({
  request: deletionRequestSchema.optional(),
});

export const deletionRequestListSchema = z.object({
  items: z.array(deletionRequestSchema),
  page: z.number().int(),
  limit: z.number().int(),
  total: z.number().int(),
});

export const deletionActionSchema = z.enum([
  "complete",
  "reject",
]);

export const deletionActionInputSchema = z.object({
  action: deletionActionSchema,
  rejectionReason: z.string().max(500).optional(),
});

export const dataExportFileKindSchema = z.enum([
  "prescription",
  "report",
]);

export const dataExportFileSchema = z.object({
  kind: dataExportFileKindSchema,
  label: z.string(),
  createdAt: z.string().datetime({ offset: true }),
  downloadUrl: z.string(),
  expiresAt: z.string().datetime({ offset: true }),
});

/**
 * DPDP Act 2023 requires consent to be demonstrable, which means queryable — not
 * a boolean somewhere but a record of when it was given and to what.
 */
export const consentRecordSchema = z.object({
  consentedAt: z.string().datetime({ offset: true }).nullable(),
  policyVersion: z.string().nullable(),
});

export const userRoleSchema = z.enum([
  "patient",
  "doctor",
  "admin",
]);

export const genderSchema = z.enum([
  "male",
  "female",
  "other",
]);

export const addressSchema = z.object({
  id: objectIdSchema,
  label: z.string(),
  line1: z.string(),
  line2: z.string().nullable().optional(),
  city: z.string(),
  state: z.string(),
  pincode: z.string(),
  isDefault: z.boolean(),
});

export const userStatusSchema = z.enum([
  "active",
  "suspended",
]);

export const userSchema = z.object({
  id: objectIdSchema,
  role: userRoleSchema,
  phone: z.string(),
  name: z.string(),
  email: z.string().nullable().optional(),
  gender: genderSchema.optional(),
  dateOfBirth: z.string().nullable().optional(),
  preferredLanguage: z.string(),
  timezone: z.string(),
  addresses: z.array(addressSchema).optional(),
  occupation: z.string().nullable().optional(),
  allergies: z.array(z.string()).optional(),
  consentedAt: z.string().datetime({ offset: true }).nullable().optional(),
  status: userStatusSchema,
  profileCompletedAt: z.string().datetime({ offset: true }).nullable().optional(),
  createdAt: z.string().datetime({ offset: true }),
});

export const consultationTypeSchema = z.enum([
  "paid",
  "follow_up",
]);

/**
 * created -> awaiting_payment -> ringing -> accepted -> in_call -> completed,
 * with rejected / timeout / cancelled / failed -> refunded as terminal branches.
 * Transitions are enforced by the state machine in ConsultationService; an
 * illegal transition throws rather than silently no-opping.
 */
export const consultationStatusSchema = z.enum([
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
]);

export const consultationTimestampsSchema = z.object({
  ringingAt: z.string().datetime({ offset: true }).nullable().optional(),
  acceptedAt: z.string().datetime({ offset: true }).nullable().optional(),
  joinedAt: z.string().datetime({ offset: true }).nullable().optional(),
  endedAt: z.string().datetime({ offset: true }).nullable().optional(),
});

/**
 * `...JoinedAt` and `...LeftAt` are the edges of a participant's presence in the
 * call; `...LastSeenAt` is their most recent heartbeat. The three answer
 * different questions — "did they ever arrive", "did they say goodbye", and "are
 * they still there right now" — and a dropped network only moves the third.
 */
export const consultationParticipantsSchema = z.object({
  patientJoinedAt: z.string().datetime({ offset: true }).nullable().optional(),
  doctorJoinedAt: z.string().datetime({ offset: true }).nullable().optional(),
  patientLeftAt: z.string().datetime({ offset: true }).nullable().optional(),
  doctorLeftAt: z.string().datetime({ offset: true }).nullable().optional(),
  patientLastSeenAt: z.string().datetime({ offset: true }).nullable().optional(),
  doctorLastSeenAt: z.string().datetime({ offset: true }).nullable().optional(),
});

export const consultationFailureReasonSchema = z.enum([
  "token_error",
  "no_peer",
  "join_failed",
  "network_lost",
  "other",
]);

export const cancelledBySchema = z.enum([
  "patient",
  "doctor",
  "system",
]);

/**
 * Immutable, written at creation. The only kind of denormalisation permitted —
 * a fee change or a name correction must not rewrite history.
 */
export const consultationSnapshotSchema = z.object({
  doctorName: z.string(),
  doctorRegNo: z.string(),
  fee: paiseSchema,
});

export const consultationSchema = z.object({
  id: objectIdSchema,
  patientId: objectIdSchema,
  doctorId: objectIdSchema,
  type: consultationTypeSchema,
  status: consultationStatusSchema,
  roomId: z.string(),
  agoraChannel: z.string(),
  paymentId: objectIdSchema.optional(),
  followUpPlanId: objectIdSchema.optional(),
  refundId: objectIdSchema.optional(),
  symptoms: z.string().optional(),
  reportIds: z.array(objectIdSchema).optional(),
  scheduledAt: z.string().datetime({ offset: true }).nullable().optional(),
  timestamps: consultationTimestampsSchema,
  participants: consultationParticipantsSchema,
  failureReason: consultationFailureReasonSchema.optional(),
  cancelledBy: cancelledBySchema.optional(),
  snapshot: consultationSnapshotSchema,
  createdAt: z.string().datetime({ offset: true }),
});

export const prescriptionKindSchema = z.enum([
  "digital",
  "uploaded",
]);

export const productFormSchema = z.enum([
  "churna",
  "kashaya",
  "taila",
  "ghrita",
  "vati",
  "bhasma",
  "lehya",
  "other",
]);

export const prescriptionMedicineSchema = z.object({
  productId: objectIdSchema.optional(),
  name: z.string(),
  form: productFormSchema.optional(),
  dosage: z.string(),
  anupana: z.string().nullable().optional(),
  timing: z.string(),
  durationDays: z.number().int().min(1),
  instructions: z.string().nullable().optional(),
  quantity: z.number().int().min(1).max(99).nullable().optional(),
});

/** Immutable. Printed on the PDF the patient shows a pharmacist. */
export const prescriptionSnapshotSchema = z.object({
  doctorName: z.string(),
  qualifications: z.array(z.string()),
  registrationNumber: z.string(),
  issuedAt: z.string().datetime({ offset: true }),
});

export const prescriptionSchema = z.object({
  id: objectIdSchema,
  consultationId: objectIdSchema,
  doctorId: objectIdSchema,
  patientId: objectIdSchema,
  kind: prescriptionKindSchema,
  medicines: z.array(prescriptionMedicineSchema),
  advice: z.string().optional(),
  dietAdvice: z.string().optional(),
  followUpAfterDays: z.number().int().nullable().optional(),
  uploadedFileUrl: z.string().nullable().optional(),
  pdfUrl: z.string().nullable().optional(),
  supersedesId: objectIdSchema.optional(),
  snapshot: prescriptionSnapshotSchema,
  createdAt: z.string().datetime({ offset: true }).optional(),
});

export const medicalReportSchema = z.object({
  id: objectIdSchema,
  patientId: objectIdSchema,
  consultationId: objectIdSchema.optional(),
  fileUrl: z.string().nullable().optional(),
  fileName: z.string(),
  mimeType: z.string(),
  sizeBytes: z.number().int(),
  createdAt: z.string().datetime({ offset: true }),
});

/** Immutable snapshot. The price the patient actually paid. */
export const orderItemSchema = z.object({
  productId: objectIdSchema,
  name: z.string(),
  brand: z.string(),
  sku: z.string(),
  unitPrice: paiseSchema,
  quantity: z.number().int(),
  gstRate: z.number().int(),
});

/** Immutable snapshot, so editing the address book cannot rewrite an order. */
export const orderAddressSchema = z.object({
  name: z.string(),
  phone: z.string(),
  line1: z.string(),
  line2: z.string().nullable().optional(),
  city: z.string(),
  state: z.string(),
  pincode: z.string(),
});

export const orderAmountsSchema = z.object({
  subtotal: paiseSchema,
  deliveryFee: paiseSchema,
  discount: paiseSchema,
  gstTotal: paiseSchema,
  grandTotal: paiseSchema,
});

/**
 * pending_payment -> confirmed -> packed -> shipped -> out_for_delivery ->
 * delivered, plus cancelled / returned / refunded. Stock is decremented in the
 * same transaction as pending_payment -> confirmed.
 */
export const orderStatusSchema = z.enum([
  "pending_payment",
  "confirmed",
  "packed",
  "shipped",
  "out_for_delivery",
  "delivered",
  "cancelled",
  "returned",
  "refunded",
]);

export const orderTimelineEntrySchema = z.object({
  status: orderStatusSchema,
  at: z.string().datetime({ offset: true }),
  note: z.string().nullable().optional(),
});

export const orderDeliverySchema = z.object({
  partner: z.string().nullable().optional(),
  awb: z.string().nullable().optional(),
  trackingUrl: z.string().nullable().optional(),
  estimatedAt: z.string().datetime({ offset: true }).nullable().optional(),
  deliveredAt: z.string().datetime({ offset: true }).nullable().optional(),
});

export const orderSchema = z.object({
  id: objectIdSchema,
  orderNumber: z.string(),
  userId: objectIdSchema,
  prescriptionId: objectIdSchema.optional(),
  items: z.array(orderItemSchema),
  address: orderAddressSchema,
  amounts: orderAmountsSchema,
  paymentId: objectIdSchema.optional(),
  status: orderStatusSchema,
  timeline: z.array(orderTimelineEntrySchema),
  delivery: orderDeliverySchema.optional(),
  invoiceUrl: z.string().nullable().optional(),
  createdAt: z.string().datetime({ offset: true }),
});

export const notificationChannelSchema = z.enum([
  "push",
  "sms",
  "email",
  "inapp",
]);

export const notificationChannelStatusSchema = z.enum([
  "queued",
  "sent",
  "failed",
]);

export const notificationChannelStateSchema = z.object({
  channel: notificationChannelSchema,
  status: notificationChannelStatusSchema,
  sentAt: z.string().datetime({ offset: true }).nullable().optional(),
});

export const notificationSchema = z.object({
  id: objectIdSchema,
  type: z.string(),
  title: z.string(),
  body: z.string(),
  data: z.record(z.unknown()).optional(),
  channels: z.array(notificationChannelStateSchema).optional(),
  readAt: z.string().datetime({ offset: true }).nullable().optional(),
  createdAt: z.string().datetime({ offset: true }),
});

export const medicineReminderSourceSchema = z.enum([
  "prescription",
  "standalone",
]);

/**
 * Copied from `prescription.medicines[medicineIndex]` at creation, or typed by the
 * patient for a standalone reminder.
 *
 * A denormalised copy, and permitted as an **immutable snapshot** (docs/data-model
 * rule): a prescription can never be edited, so the source of these fields cannot
 * drift away from the copy. It also means dose history stays readable after the
 * prescription it came from has been superseded.
 */
export const reminderSnapshotSchema = z.object({
  medicineName: z.string().min(1).max(200),
  dosage: z.string().max(200).nullable().optional(),
  anupana: z.string().max(200).nullable().optional(),
  form: productFormSchema.optional(),
});

/**
 * active -> paused -> active, and either may end at completed or cancelled.
 * `completed` is written by the server when the course runs past `endsOn`;
 * `cancelled` is the patient stopping it. Both are terminal — dose history is
 * anchored to the reminder that produced it, so reviving one would extend a course
 * whose adherence has already been reported.
 */
export const reminderStatusSchema = z.enum([
  "active",
  "paused",
  "completed",
  "cancelled",
]);

export const medicineReminderSchema = z.object({
  id: objectIdSchema,
  source: medicineReminderSourceSchema,
  prescriptionId: objectIdSchema.optional(),
  medicineIndex: z.number().int().min(0).nullable().optional(),
  snapshot: reminderSnapshotSchema,
  times: z.array(z.string().regex(new RegExp("^([01][0-9]|2[0-3]):[0-5][0-9]$"))),
  timezone: z.string(),
  daysOfWeek: z.array(z.number().int().min(0).max(6)),
  startsOn: z.string(),
  endsOn: z.string().nullable().optional(),
  status: reminderStatusSchema,
  nextDueAt: z.string().datetime({ offset: true }).nullable().optional(),
  prescriptionSuperseded: z.boolean(),
  createdAt: z.string().datetime({ offset: true }),
});

/**
 * pending -> taken | skipped | missed, and missed -> taken | skipped so a dose that
 * was taken without being tapped can be corrected. `taken` and `skipped` are final.
 */
export const doseStatusSchema = z.enum([
  "pending",
  "taken",
  "skipped",
  "missed",
]);

export const doseLogSchema = z.object({
  id: objectIdSchema,
  reminderId: objectIdSchema,
  medicineName: z.string(),
  dueAt: z.string().datetime({ offset: true }),
  localDate: z.string(),
  localTime: z.string().regex(new RegExp("^([01][0-9]|2[0-3]):[0-5][0-9]$")),
  timezone: z.string(),
  status: doseStatusSchema,
  actedAt: z.string().datetime({ offset: true }).nullable().optional(),
});

/**
 * The whole of what is held about one person.
 *
 * Every section is the **same shape the app already shows** — a `Consultation`
 * here is the `Consultation` the patient sees in their history, not a dump of the
 * stored document. That is deliberate: an export built from raw collections drifts
 * the moment a field is added, and a raw dump leaks internal fields the patient
 * cannot interpret and we did not intend to publish.
 */
export const dataExportSchema = z.object({
  generatedAt: z.string().datetime({ offset: true }),
  retentionNotice: z.string(),
  profile: userSchema,
  addresses: z.array(addressSchema),
  consent: consentRecordSchema,
  consultations: z.array(consultationSchema),
  prescriptions: z.array(prescriptionSchema),
  reports: z.array(medicalReportSchema),
  orders: z.array(orderSchema),
  notifications: z.array(notificationSchema),
  medicineReminders: z.array(medicineReminderSchema),
  doses: z.array(doseLogSchema),
  files: z.array(dataExportFileSchema),
});

export const errorDetailSchema = z.object({
  code: z.string(),
  message: z.string(),
  details: z.record(z.unknown()).nullable().optional(),
});

export const errorEnvelopeSchema = z.object({
  error: errorDetailSchema,
});

export const acknowledgementSchema = z.object({
  ok: z.boolean(),
});

export const countResponseSchema = z.object({
  count: z.number().int(),
});

export const signedUrlSchema = z.object({
  url: z.string().url(),
  expiresAt: z.string().datetime({ offset: true }),
});

export const paginationMetaSchema = z.object({
  page: z.number().int(),
  limit: z.number().int(),
  total: z.number().int(),
});

export const healthStatusSchema = z.enum([
  "ok",
  "degraded",
]);

export const dependencyStatusSchema = z.enum([
  "connected",
  "disconnected",
]);

export const healthReportSchema = z.object({
  status: healthStatusSchema,
  mongo: dependencyStatusSchema,
  redis: dependencyStatusSchema,
  version: z.string(),
});

export const devicePlatformSchema = z.enum([
  "ios",
  "android",
  "web",
]);

export const verificationStatusSchema = z.enum([
  "pending",
  "verified",
  "rejected",
]);

export const presenceStatusSchema = z.enum([
  "available",
  "busy",
  "offline",
]);

export const followUpPlanStatusSchema = z.enum([
  "active",
  "exhausted",
  "expired",
]);

/**
 * What a client may assert. Deliberately narrower than `DoseStatus`: only the
 * server marks a dose `missed`, and nothing returns one to `pending`.
 */
export const doseLogActionSchema = z.enum([
  "taken",
  "skipped",
]);

export const productCategorySchema = z.enum([
  "classical",
  "patent",
  "rasaushadha",
  "organic",
  "wellness",
]);

/**
 * Only ever moves on a verified Razorpay webhook (CLAUDE.md rule 4). The
 * client's success callback updates the UI, never the database.
 */
export const paymentStatusSchema = z.enum([
  "created",
  "captured",
  "failed",
  "refunded",
  "partially_refunded",
]);

export const paymentPurposeSchema = z.enum([
  "consultation",
  "order",
]);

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
export const consultationPaymentPurposeSchema = z.enum([
  "consultation",
]);

export const refundStatusSchema = z.enum([
  "pending",
  "processed",
  "failed",
]);

export const refundReasonSchema = z.enum([
  "video_failure",
  "doctor_no_show",
  "cancelled",
  "order_returned",
  "manual",
]);

export const reviewStatusSchema = z.enum([
  "pending",
  "approved",
  "rejected",
]);

export const doctorSortSchema = z.enum([
  "rating",
  "fee_asc",
  "fee_desc",
  "experience",
]);

export const productSortSchema = z.enum([
  "relevance",
  "price_asc",
  "price_desc",
  "newest",
  "rating",
]);

export const analyticsMetricSchema = z.enum([
  "revenue",
  "consultations",
  "products",
  "doctors",
]);

export const razorpayEventTypeSchema = z.enum([
  "payment.captured",
  "payment.failed",
  "refund.processed",
]);

export const addressInputSchema = z.object({
  label: z.string().min(1).max(40),
  line1: z.string().min(1).max(200),
  line2: z.string().max(200).nullable().optional(),
  city: z.string().min(1).max(80),
  state: z.string().min(1).max(80),
  pincode: z.string().regex(new RegExp("^[1-9][0-9]{5}$")),
  isDefault: z.boolean().optional(),
});

export const addressListSchema = z.object({
  data: z.array(addressSchema),
});

export const doctorRatingSchema = z.object({
  average: z.number(),
  count: z.number().int(),
});

export const doctorProfileSchema = z.object({
  id: objectIdSchema,
  userId: objectIdSchema,
  name: z.string(),
  registrationNumber: z.string(),
  registrationCouncil: z.string(),
  qualifications: z.array(z.string()),
  specialisations: z.array(z.string()),
  languages: z.array(z.string()),
  experienceYears: z.number().int(),
  bio: z.string().optional(),
  photoUrl: z.string().nullable().optional(),
  city: z.string().optional(),
  state: z.string().optional(),
  consultationFee: paiseSchema,
  slotMinutes: z.number().int().optional(),
  verificationStatus: verificationStatusSchema,
  rating: doctorRatingSchema,
  isAcceptingPatients: z.boolean(),
  presence: presenceStatusSchema.optional(),
  hasPendingChange: z.boolean().optional(),
});

export const currentUserSchema = z.object({
  user: userSchema,
  doctorProfile: doctorProfileSchema.optional(),
});

export const updateProfileRequestSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  email: z.string().email().nullable().optional(),
  gender: genderSchema.optional(),
  dateOfBirth: z.string().nullable().optional(),
  preferredLanguage: z.string().min(2).max(8).optional(),
  timezone: z.string().min(1).max(64).optional(),
  occupation: z.string().max(120).nullable().optional(),
  allergies: z.array(z.string().min(1).max(80)).optional(),
});

export const createSessionRequestSchema = z.object({
  firebaseIdToken: z.string().min(1),
  consent: z.boolean().optional(),
});

export const loginRequestSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(128),
});

export const registerRequestSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(128),
  consent: z.boolean(),
});

export const payoutDetailsMethodSchema = z.enum([
  "upi",
  "bank",
]);

/**
 * Only what a manual transfer actually needs. No PAN, no cancelled cheque, no
 * statements — data nobody uses is data that can only leak.
 */
export const payoutDetailsInputSchema = z.object({
  method: payoutDetailsMethodSchema,
  upiId: z.string().max(120).optional(),
  accountHolderName: z.string().max(120).optional(),
  accountNumber: z.string().max(40).optional(),
  ifsc: z.string().max(20).optional(),
  bankName: z.string().max(120).optional(),
});

export const doctorDocumentInputSchema = z.object({
  objectKey: z.string().min(1).max(500),
  fileName: z.string().min(1).max(200),
  mimeType: z.string().min(1).max(120),
  sizeBytes: z.number().int().min(1),
  label: z.string().max(120).optional(),
});

export const registerDoctorRequestSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(128),
  consent: z.boolean(),
  name: z.string().min(1).max(120),
  phone: z.string().regex(new RegExp("^\\+91[6-9][0-9]{9}$")),
  qualifications: z.array(z.string().min(1).max(80)).optional(),
  specialisations: z.array(z.string().min(1).max(60)),
  languages: z.array(z.string().min(1).max(40)),
  experienceYears: z.number().int().min(0).max(60).optional(),
  city: z.string().max(80).optional(),
  state: z.string().max(80).optional(),
  consultationFee: paiseSchema,
  bio: z.string().max(2000).optional(),
  payoutDetails: payoutDetailsInputSchema,
  termsAccepted: z.boolean(),
  photoObjectKey: z.string().min(1).max(500).optional(),
  documents: z.array(doctorDocumentInputSchema).optional(),
});

export const registerDoctorResponseSchema = z.object({
  user: userSchema,
  verificationStatus: verificationStatusSchema,
});

export const refreshRequestSchema = z.object({
  refreshToken: z.string().min(1),
});

export const logoutRequestSchema = z.object({
  refreshToken: z.string().optional(),
  deviceToken: z.string().optional(),
});

export const sessionResponseSchema = z.object({
  accessToken: z.string(),
  refreshToken: z.string(),
  expiresIn: z.number().int(),
  user: userSchema,
});

export const deviceTokenInputSchema = z.object({
  token: z.string().min(1),
  platform: devicePlatformSchema,
});

export const startOtpRequestSchema = z.object({
  phone: z.string().regex(new RegExp("^\\+91[6-9][0-9]{9}$")),
});

export const startOtpResponseSchema = z.object({
  remainingAttempts: z.number().int(),
  windowSeconds: z.number().int(),
});

/**
 * Decides the object-key prefix and the MIME/size allowlist. The server picks
 * both — a client cannot widen either.
 */
export const uploadPurposeSchema = z.enum([
  "medical_report",
  "prescription_scan",
  "doctor_photo",
  "product_image",
  "doctor_document",
  "banner_image",
  "landing_media",
  "doctor_application_photo",
  "doctor_application_document",
]);

export const signUploadRequestSchema = z.object({
  purpose: uploadPurposeSchema,
  fileName: z.string().min(1).max(200),
  contentType: z.string().min(1).max(120),
  sizeBytes: z.number().int().min(1),
});

/** Upload purposes allowed on the unauthenticated application form. */
export const applicationUploadPurposeSchema = z.enum([
  "doctor_application_photo",
  "doctor_application_document",
]);

/**
 * Unauthenticated upload for the practitioner application form. Only the two
 * `doctor_application_*` purposes are accepted.
 */
export const signApplicationUploadRequestSchema = z.object({
  purpose: applicationUploadPurposeSchema,
  fileName: z.string().min(1).max(200),
  contentType: z.string().min(1).max(120),
  sizeBytes: z.number().int().min(1),
});

export const signedUploadSchema = z.object({
  uploadUrl: z.string(),
  objectKey: z.string(),
  expiresAt: z.string().datetime({ offset: true }),
  maxSizeBytes: z.number().int(),
});

export const doctorListSchema = z.object({
  data: z.array(doctorProfileSchema),
  meta: paginationMetaSchema,
});

export const availabilitySlotSchema = z.object({
  start: z.string().regex(new RegExp("^([01][0-9]|2[0-3]):[0-5][0-9]$")),
  end: z.string().regex(new RegExp("^([01][0-9]|2[0-3]):[0-5][0-9]$")),
});

export const weeklyAvailabilitySchema = z.object({
  dayOfWeek: z.number().int().min(0).max(6),
  slots: z.array(availabilitySlotSchema),
});

export const availabilityOverrideSchema = z.object({
  date: z.string(),
  isUnavailable: z.boolean(),
  slots: z.array(availabilitySlotSchema).optional(),
});

export const doctorAvailabilitySchema = z.object({
  doctorId: objectIdSchema,
  timezone: z.string(),
  weekly: z.array(weeklyAvailabilitySchema),
  overrides: z.array(availabilityOverrideSchema),
});

export const doctorAvailabilityInputSchema = z.object({
  timezone: z.string().optional(),
  weekly: z.array(weeklyAvailabilitySchema),
  overrides: z.array(availabilityOverrideSchema).optional(),
});

export const doctorPresenceSchema = z.object({
  doctorId: objectIdSchema,
  status: presenceStatusSchema,
  manualOverride: presenceStatusSchema.optional(),
  lastHeartbeatAt: z.string().datetime({ offset: true }).nullable().optional(),
});

/**
 * Sets the doctor's manual override. **Omit `manualOverride` to clear it** and
 * hand the decision back to the published schedule and the heartbeat.
 *
 * Optional rather than required on purpose: without a way to clear it, the
 * toggle is a one-way door. A doctor who marks themselves Busy for an hour has
 * no route back to "follow my hours", and `manualOverride: 'available'` is not
 * the same thing — it means "always available", including at 3am.
 */
export const presenceUpdateRequestSchema = z.object({
  manualOverride: presenceStatusSchema.optional(),
});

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
export const updateDoctorProfileRequestSchema = z.object({
  bio: z.string().max(300).optional(),
  languages: z.array(z.string()).optional(),
  isAcceptingPatients: z.boolean().optional(),
});

export const availableSlotSchema = z.object({
  startsAt: z.string().datetime({ offset: true }),
  endsAt: z.string().datetime({ offset: true }),
});

/**
 * A verification document — a degree certificate, a council registration, an
 * identity paper. **Never returned on a public or practitioner-facing payload.**
 * Only `GET /admin/doctors/{doctorId}` carries these, and only as short-TTL signed
 * URLs minted after the caller has been checked.
 */
export const doctorDocumentSchema = z.object({
  objectKey: z.string().optional(),
  url: z.string().nullable().optional(),
  fileName: z.string(),
  mimeType: z.string(),
  sizeBytes: z.number().int(),
  label: z.string().nullable().optional(),
  uploadedAt: z.string().datetime({ offset: true }),
});

export const doctorProfileChangeStatusSchema = z.enum([
  "pending",
  "approved",
  "rejected",
]);

/**
 * The reviewable half of a practitioner's profile. Every field is optional: a
 * change request carries only what is being changed, and the same shape is used
 * for the approved values it is being compared against, so an admin sees a true
 * field-by-field diff rather than two whole profiles.
 */
export const doctorProfileChangeFieldsSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  specialisations: z.array(z.string()).optional(),
  qualifications: z.array(z.string()).optional(),
  registrationNumber: z.string().min(1).max(60).optional(),
  registrationCouncil: z.string().max(120).optional(),
  city: z.string().max(80).optional(),
  state: z.string().max(80).optional(),
  experienceYears: z.number().int().min(0).max(80).optional(),
  consultationFee: paiseSchema.optional(),
  photoObjectKey: z.string().max(300).optional(),
  documents: z.array(doctorDocumentInputSchema).optional(),
});

export const doctorProfileChangeSchema = z.object({
  id: objectIdSchema,
  doctorId: objectIdSchema,
  doctorName: z.string(),
  status: doctorProfileChangeStatusSchema,
  requested: doctorProfileChangeFieldsSchema,
  current: doctorProfileChangeFieldsSchema,
  reviewerNote: z.string().nullable().optional(),
  reviewedAt: z.string().datetime({ offset: true }).nullable().optional(),
  createdAt: z.string().datetime({ offset: true }),
});

export const doctorProfileChangeListSchema = z.object({
  data: z.array(doctorProfileChangeSchema),
  meta: paginationMetaSchema,
});

/**
 * A rejection note is strongly advised and not enforced — a practitioner told
 * only "rejected" has nothing to correct, but an admin blocked by a required field
 * writes "no" and moves on, which is worse.
 */
export const reviewProfileChangeRequestSchema = z.object({
  note: z.string().max(500).optional(),
});

/**
 * The masked form, and the **only** shape a practitioner or a listing ever sees.
 * `last4` is stored in plaintext beside the sealed fields precisely so a screen can
 * say "•••• 4471" without decrypting anything — which keeps the audited reveal a
 * deliberate act rather than something every page does by accident.
 */
export const payoutDetailsSummarySchema = z.object({
  configured: z.boolean(),
  method: payoutDetailsMethodSchema.optional(),
  last4: z.string().nullable().optional(),
  bankName: z.string().nullable().optional(),
  updatedAt: z.string().datetime({ offset: true }).nullable().optional(),
});

/**
 * Decrypted. Returned by exactly one endpoint —
 * `GET /admin/doctors/{doctorId}/payout-details` — which writes an audit row
 * before it answers. Reading somebody's bank account leaves a trace.
 */
export const payoutDetailsFullSchema = z.object({
  method: payoutDetailsMethodSchema,
  upiId: z.string().nullable().optional(),
  accountHolderName: z.string().nullable().optional(),
  accountNumber: z.string().nullable().optional(),
  ifsc: z.string().nullable().optional(),
  bankName: z.string().nullable().optional(),
  updatedAt: z.string().datetime({ offset: true }),
});

/**
 * Both consents a practitioner gives, each with its version.
 *
 * Distinct from `ConsentRecord`, which records the single DPDP privacy consent
 * every user gives and is already carried on the data export. A practitioner
 * agrees to two separate things — the privacy notice and the terms of engagement —
 * and DPDP wants consent demonstrable, which means knowing *to what*, not just
 * that a box was ticked.
 */
export const doctorConsentRecordSchema = z.object({
  privacyAcceptedAt: z.string().datetime({ offset: true }).nullable().optional(),
  privacyVersion: z.string().nullable().optional(),
  termsAcceptedAt: z.string().datetime({ offset: true }).nullable().optional(),
  termsVersion: z.string().nullable().optional(),
});

/** Everything an admin needs to verify a registration, in one payload. */
export const adminDoctorDetailSchema = z.object({
  doctor: doctorProfileSchema,
  email: z.string().nullable(),
  phone: z.string().nullable().optional(),
  documents: z.array(doctorDocumentSchema),
  payoutDetails: payoutDetailsSummarySchema,
  consents: doctorConsentRecordSchema,
  availability: doctorAvailabilitySchema.optional(),
  verificationNote: z.string().nullable().optional(),
  pendingChange: doctorProfileChangeSchema.optional(),
});

/**
 * The profile and the next available slots. **Reviews are not here** — they are
 * paginated at `GET /doctors/{doctorId}/reviews`, and embedding them created a
 * module cycle on the server. The profile page fetches both in parallel.
 */
export const publicDoctorDetailSchema = z.object({
  doctor: doctorProfileSchema,
  nextSlots: z.array(availableSlotSchema),
});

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
export const doctorDashboardSchema = z.object({
  todayConsultations: z.number().int(),
  completedToday: z.number().int(),
  grossToday: paiseSchema,
  earningsToday: paiseSchema,
  monthGross: paiseSchema,
  monthEarnings: paiseSchema,
  pendingPayout: paiseSchema,
  paidToDate: paiseSchema,
  ringing: z.array(consultationSchema),
});

/**
 * Where a single consultation's earnings have got to. `unpaid` means it has not
 * been included in any payout batch yet — it is the practitioner's pending
 * balance, not a problem.
 */
export const earningsPayoutStatusSchema = z.enum([
  "unpaid",
  "pending",
  "processing",
  "paid",
  "cancelled",
]);

/**
 * One completed, paid, unrefunded consultation and what it earned.
 *
 * `commissionBps` is the rate that consultation was **settled at**, not the rate
 * in force today. A platform that changed its cut last week must not restate what
 * a practitioner earned last month, which is why the rate is stamped onto the
 * consultation at completion rather than read live.
 */
export const earningsLineSchema = z.object({
  consultationId: objectIdSchema,
  at: z.string().datetime({ offset: true }),
  patientName: z.string().optional(),
  gross: paiseSchema,
  commission: paiseSchema,
  net: paiseSchema,
  commissionBps: bpsSchema,
  payoutStatus: earningsPayoutStatusSchema,
  payoutId: objectIdSchema.optional(),
});

/**
 * Free follow-ups are counted and never valued. They earn nothing by design, and
 * folding them into the consultation count without saying so would make a
 * practitioner's average-per-consultation look like a pay cut.
 */
export const earningsSummarySchema = z.object({
  consultations: z.number().int(),
  freeFollowUps: z.number().int(),
  gross: paiseSchema,
  commission: paiseSchema,
  net: paiseSchema,
  pendingPayout: paiseSchema,
  paidOut: paiseSchema,
});

/** One day or one month of the range, for the chart. */
export const earningsBucketSchema = z.object({
  label: z.string(),
  gross: paiseSchema,
  commission: paiseSchema,
  net: paiseSchema,
  consultations: z.number().int(),
});

export const earningsReportSchema = z.object({
  from: z.string().datetime({ offset: true }),
  to: z.string().datetime({ offset: true }),
  summary: earningsSummarySchema,
  buckets: z.array(earningsBucketSchema),
  lines: z.array(earningsLineSchema),
});

/**
 * `paid` records that the company transferred the money by whatever means it
 * actually uses. **Nothing in this platform moves money to a practitioner** — a
 * payout row is a record of an external transfer, not an instruction to make one.
 */
export const payoutStatusSchema = z.enum([
  "pending",
  "processing",
  "paid",
  "cancelled",
]);

export const payoutMethodSchema = z.enum([
  "bank_transfer",
  "upi",
  "cheque",
  "cash",
  "other",
]);

export const doctorPayoutSchema = z.object({
  id: objectIdSchema,
  doctorId: objectIdSchema,
  doctorName: z.string(),
  periodFrom: z.string().datetime({ offset: true }),
  periodTo: z.string().datetime({ offset: true }),
  consultationCount: z.number().int(),
  gross: paiseSchema,
  commission: paiseSchema,
  net: paiseSchema,
  status: payoutStatusSchema,
  method: payoutMethodSchema.optional(),
  reference: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
  paidAt: z.string().datetime({ offset: true }).nullable().optional(),
  createdAt: z.string().datetime({ offset: true }),
});

export const doctorPayoutListSchema = z.object({
  data: z.array(doctorPayoutSchema),
  meta: paginationMetaSchema,
});

/**
 * Gathers every completed, paid, unrefunded consultation in the window that is
 * not already in a payout, and records the batch. An empty window is refused
 * rather than creating a zero payout, which would be a row nobody can explain.
 */
export const createPayoutRequestSchema = z.object({
  doctorId: objectIdSchema,
  from: z.string().datetime({ offset: true }),
  to: z.string().datetime({ offset: true }),
  notes: z.string().max(500).optional(),
});

/**
 * `status` moves the batch along. `paidAt` is set by the server when the status
 * becomes `paid` and is not accepted here — a payout date typed by hand drifts
 * from the transfer it records.
 */
export const updatePayoutRequestSchema = z.object({
  status: payoutStatusSchema.optional(),
  method: payoutMethodSchema.optional(),
  reference: z.string().max(120).optional(),
  notes: z.string().max(500).optional(),
});

export const payoutSummaryRowSchema = z.object({
  doctorId: objectIdSchema,
  doctorName: z.string(),
  consultations: z.number().int(),
  gross: paiseSchema,
  commission: paiseSchema,
  net: paiseSchema,
  pendingPayout: paiseSchema,
  paidOut: paiseSchema,
});

export const payoutSummarySchema = z.object({
  data: z.array(payoutSummaryRowSchema),
});

export const consultationListSchema = z.object({
  data: z.array(consultationSchema),
  meta: paginationMetaSchema,
});

export const eligibilityRequestSchema = z.object({
  doctorId: objectIdSchema,
});

export const eligibilityResponseSchema = z.object({
  canBookFree: z.boolean(),
  planId: objectIdSchema.optional(),
  remainingCalls: z.number().int().optional(),
  fee: paiseSchema,
});

export const createConsultationRequestSchema = z.object({
  doctorId: objectIdSchema,
  symptoms: z.string().min(1).max(2000),
  reportIds: z.array(objectIdSchema).optional(),
  useFollowUpPlan: z.boolean().optional(),
  scheduledAt: z.string().datetime({ offset: true }).nullable().optional(),
});

export const rejectConsultationRequestSchema = z.object({
  reason: z.string().max(500).optional(),
});

export const cancelConsultationRequestSchema = z.object({
  reason: z.string().max(500).optional(),
});

export const reportFailureRequestSchema = z.object({
  reason: consultationFailureReasonSchema,
  detail: z.string().max(500).optional(),
});

export const joinResponseSchema = z.object({
  channel: z.string(),
  token: z.string(),
  uid: z.number().int(),
  expiresAt: z.string().datetime({ offset: true }),
  appId: z.string(),
});

export const diagnosisSchema = z.object({
  name: z.string(),
  code: z.string().nullable().optional(),
});

export const consultationNotesSchema = z.object({
  consultationId: objectIdSchema,
  doctorId: objectIdSchema,
  chiefComplaint: z.string().optional(),
  findings: z.string().optional(),
  diagnosis: z.array(diagnosisSchema).optional(),
  prakriti: z.string().nullable().optional(),
  notes: z.string().optional(),
  updatedAt: z.string().datetime({ offset: true }).optional(),
});

export const consultationNotesInputSchema = z.object({
  chiefComplaint: z.string().max(2000).optional(),
  findings: z.string().max(4000).optional(),
  diagnosis: z.array(diagnosisSchema).optional(),
  prakriti: z.string().max(120).nullable().optional(),
  notes: z.string().max(8000).optional(),
});

export const diagnosisHistoryEntrySchema = z.object({
  consultationId: objectIdSchema,
  at: z.string().datetime({ offset: true }),
  doctorName: z.string().optional(),
  diagnosis: z.array(diagnosisSchema),
});

export const diagnosisHistoryListSchema = z.object({
  data: z.array(diagnosisHistoryEntrySchema),
});

export const prescriptionListSchema = z.object({
  data: z.array(prescriptionSchema),
  meta: paginationMetaSchema,
});

export const createPrescriptionRequestSchema = z.object({
  medicines: z.array(prescriptionMedicineSchema),
  advice: z.string().max(4000).optional(),
  dietAdvice: z.string().max(4000).optional(),
  followUpAfterDays: z.number().int().min(1).nullable().optional(),
  supersedesId: objectIdSchema.optional(),
});

/**
 * For a handwritten script the Vaidya photographed. `objectKey` comes from
 * `POST /uploads/sign` — not a URL, because a client-supplied URL is a client
 * pointing the record at a file of its choosing.
 */
export const uploadPrescriptionRequestSchema = z.object({
  objectKey: z.string().min(1).max(300),
  advice: z.string().max(4000).optional(),
});

export const registerReportRequestSchema = z.object({
  objectKey: z.string().min(1).max(300),
  fileName: z.string().min(1).max(200),
  consultationId: objectIdSchema.optional(),
});

export const medicalReportListSchema = z.object({
  data: z.array(medicalReportSchema),
});

export const followUpPlanSchema = z.object({
  id: objectIdSchema,
  patientId: objectIdSchema,
  doctorId: objectIdSchema,
  doctorName: z.string().optional(),
  sourceConsultationId: objectIdSchema,
  totalFreeCalls: z.number().int(),
  usedFreeCalls: z.number().int(),
  expiresAt: z.string().datetime({ offset: true }),
  status: followUpPlanStatusSchema,
});

export const followUpPlanListSchema = z.object({
  data: z.array(followUpPlanSchema),
});

export const medicineReminderListSchema = z.object({
  data: z.array(medicineReminderSchema),
  meta: paginationMetaSchema,
});

export const createMedicineReminderRequestSchema = z.object({
  prescriptionId: objectIdSchema.optional(),
  medicineIndex: z.number().int().min(0).nullable().optional(),
  medicineName: z.string().min(1).max(200).optional(),
  times: z.array(z.string().regex(new RegExp("^([01][0-9]|2[0-3]):[0-5][0-9]$"))),
  timezone: z.string().min(1).max(64).optional(),
  daysOfWeek: z.array(z.number().int().min(0).max(6)).optional(),
  startsOn: z.string(),
  endsOn: z.string().nullable().optional(),
});

/**
 * The patchable subset — the schedule and nothing else. `source`, `snapshot` and
 * `prescriptionId` are absent by design, so a reminder cannot be rewritten into a
 * different reminder.
 */
export const medicineReminderInputSchema = z.object({
  times: z.array(z.string().regex(new RegExp("^([01][0-9]|2[0-3]):[0-5][0-9]$"))).optional(),
  timezone: z.string().min(1).max(64).optional(),
  daysOfWeek: z.array(z.number().int().min(0).max(6)).optional(),
  startsOn: z.string().optional(),
  endsOn: z.string().nullable().optional(),
});

export const doseLogListSchema = z.object({
  data: z.array(doseLogSchema),
  meta: paginationMetaSchema,
});

export const logDoseRequestSchema = z.object({
  action: doseLogActionSchema,
});

export const adherenceSummarySchema = z.object({
  from: z.string().datetime({ offset: true }),
  to: z.string().datetime({ offset: true }),
  taken: z.number().int(),
  skipped: z.number().int(),
  missed: z.number().int(),
  pending: z.number().int(),
  adherencePercent: z.number().int().min(0).max(100).nullable().optional(),
  streakDays: z.number().int(),
});

export const productSchema = z.object({
  id: objectIdSchema,
  slug: z.string(),
  name: z.string(),
  brand: z.string(),
  category: productCategorySchema,
  subcategory: z.string().nullable().optional(),
  sku: z.string(),
  form: productFormSchema,
  description: z.string().optional(),
  indications: z.array(z.string()).optional(),
  ingredients: z.array(z.string()).optional(),
  mrp: paiseSchema,
  price: paiseSchema,
  gstRate: z.number().int(),
  hsnCode: z.string().nullable().optional(),
  stock: z.number().int(),
  lowStockThreshold: z.number().int().optional(),
  images: z.array(z.string()).optional(),
  requiresPrescription: z.boolean(),
  isActive: z.boolean(),
  rating: doctorRatingSchema.optional(),
});

export const productListSchema = z.object({
  data: z.array(productSchema),
  meta: paginationMetaSchema,
});

export const productInputSchema = z.object({
  name: z.string().min(1).max(200),
  brand: z.string().min(1).max(120),
  category: productCategorySchema,
  subcategory: z.string().max(120).nullable().optional(),
  sku: z.string().min(1).max(60),
  form: productFormSchema,
  description: z.string().max(8000).optional(),
  indications: z.array(z.string()).optional(),
  ingredients: z.array(z.string()).optional(),
  mrp: paiseSchema,
  price: paiseSchema,
  gstRate: z.union([z.literal(5), z.literal(12), z.literal(18)]),
  hsnCode: z.string().nullable().optional(),
  lowStockThreshold: z.number().int().min(0).optional(),
  images: z.array(z.string().url()).optional(),
  requiresPrescription: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

export const stockAdjustmentRequestSchema = z.object({
  delta: z.number().int(),
  note: z.string().min(1).max(200),
});

export const facetEntrySchema = z.object({
  value: z.string(),
  count: z.number().int(),
});

export const facetListSchema = z.object({
  data: z.array(facetEntrySchema),
});

export const cartItemSchema = z.object({
  productId: objectIdSchema,
  name: z.string(),
  slug: z.string(),
  image: z.string().nullable().optional(),
  quantity: z.number().int().min(1),
  unitPrice: paiseSchema,
  lineTotal: paiseSchema,
  gstRate: z.number().int().optional(),
  inStock: z.boolean(),
  requiresPrescription: z.boolean(),
  prescriptionSatisfied: z.boolean().optional(),
});

export const cartSchema = z.object({
  items: z.array(cartItemSchema),
  subtotal: paiseSchema,
  prescriptionId: objectIdSchema.optional(),
  updatedAt: z.string().datetime({ offset: true }).optional(),
});

export const cartItemInputSchema = z.object({
  productId: objectIdSchema,
  quantity: z.number().int().min(1).max(99),
});

export const cartItemQuantityInputSchema = z.object({
  quantity: z.number().int().min(1).max(99),
});

export const checkoutQuoteRequestSchema = z.object({
  addressId: objectIdSchema,
});

export const checkoutQuoteSchema = z.object({
  amounts: orderAmountsSchema,
  freeDeliveryThreshold: paiseSchema,
  blockedItems: z.array(cartItemSchema).optional(),
});

export const checkoutOrderRequestSchema = z.object({
  addressId: objectIdSchema,
  prescriptionId: objectIdSchema.optional(),
});

export const paymentOrderResponseSchema = z.object({
  razorpayOrderId: z.string(),
  amount: paiseSchema,
  currency: z.string(),
  keyId: z.string(),
  sandbox: z.boolean(),
});

export const checkoutOrderResponseSchema = z.object({
  order: orderSchema,
  payment: paymentOrderResponseSchema,
});

export const orderListSchema = z.object({
  data: z.array(orderSchema),
  meta: paginationMetaSchema,
});

export const cancelOrderRequestSchema = z.object({
  reason: z.string().max(500).optional(),
});

export const updateOrderStatusRequestSchema = z.object({
  status: orderStatusSchema,
  note: z.string().max(500).optional(),
  partner: z.string().optional(),
  awb: z.string().optional(),
  trackingUrl: z.string().url().optional(),
  estimatedAt: z.string().datetime({ offset: true }).optional(),
});

export const createPaymentOrderRequestSchema = z.object({
  purpose: consultationPaymentPurposeSchema,
  refId: objectIdSchema,
});

export const verifyPaymentRequestSchema = z.object({
  razorpayOrderId: z.string(),
  razorpayPaymentId: z.string(),
  razorpaySignature: z.string(),
});

export const simulateSandboxPaymentCaptureRequestSchema = z.object({
  razorpayOrderId: z.string(),
});

export const verifyPaymentResponseSchema = z.object({
  signatureValid: z.boolean(),
  status: paymentStatusSchema,
  awaitingWebhook: z.boolean().optional(),
});

export const paymentSchema = z.object({
  id: objectIdSchema,
  purpose: paymentPurposeSchema,
  userId: objectIdSchema,
  consultationId: objectIdSchema.optional(),
  orderId: objectIdSchema.optional(),
  amount: paiseSchema,
  currency: z.string(),
  razorpayOrderId: z.string(),
  razorpayPaymentId: z.string().nullable().optional(),
  status: paymentStatusSchema,
  method: z.string().nullable().optional(),
  createdAt: z.string().datetime({ offset: true }).optional(),
});

/**
 * Only the envelope is modelled — the payload is passed through to the Razorpay
 * SDK types on the server. Both clients need the event names, not the payload.
 */
export const razorpayWebhookEventSchema = z.object({
  event: razorpayEventTypeSchema,
  payload: z.record(z.unknown()).optional(),
});

export const refundSchema = z.object({
  id: objectIdSchema,
  paymentId: objectIdSchema,
  consultationId: objectIdSchema.optional(),
  orderId: objectIdSchema.optional(),
  amount: paiseSchema,
  reason: refundReasonSchema,
  razorpayRefundId: z.string().nullable().optional(),
  status: refundStatusSchema,
  createdAt: z.string().datetime({ offset: true }).optional(),
});

export const createRefundRequestSchema = z.object({
  paymentId: objectIdSchema,
  amount: paiseSchema,
  reason: refundReasonSchema,
  note: z.string().max(500).optional(),
});

export const reviewSchema = z.object({
  id: objectIdSchema,
  doctorId: objectIdSchema,
  patientId: objectIdSchema.optional(),
  patientName: z.string().optional(),
  consultationId: objectIdSchema,
  rating: z.number().int().min(1).max(5),
  text: z.string().optional(),
  status: reviewStatusSchema,
  createdAt: z.string().datetime({ offset: true }),
});

export const reviewListSchema = z.object({
  data: z.array(reviewSchema),
  meta: paginationMetaSchema,
});

export const createReviewRequestSchema = z.object({
  rating: z.number().int().min(1).max(5),
  text: z.string().max(2000).optional(),
});

export const moderateReviewRequestSchema = z.object({
  status: reviewStatusSchema,
  note: z.string().max(500).optional(),
});

export const notificationListSchema = z.object({
  data: z.array(notificationSchema),
  meta: paginationMetaSchema,
  unread: z.number().int().optional(),
});

/** Omit `notificationId` to mark everything read. */
export const markReadRequestSchema = z.object({
  notificationId: objectIdSchema.optional(),
});

export const notificationPreferencesSchema = z.object({
  preferences: z.record(z.unknown()),
});

export const notificationPreferenceInputSchema = z.object({
  type: z.string().min(1).max(80),
  channels: z.array(notificationChannelSchema),
});

export const auditLogSchema = z.object({
  id: objectIdSchema,
  actorId: objectIdSchema.optional(),
  actorRole: z.string(),
  action: z.string(),
  entityType: z.string(),
  entityId: objectIdSchema,
  createdAt: z.string().datetime({ offset: true }),
});

export const auditLogListSchema = z.object({
  data: z.array(auditLogSchema),
  meta: paginationMetaSchema,
});

export const publicSettingsSchema = z.object({
  supportPhone: z.string(),
  supportEmail: z.string(),
  deliveryFee: paiseSchema,
  freeDeliveryThreshold: paiseSchema,
  emergencyDisclaimer: z.string(),
});

export const settingsSchema = z.object({
  supportPhone: z.string(),
  supportEmail: z.string(),
  deliveryFee: paiseSchema,
  freeDeliveryThreshold: paiseSchema,
  emergencyDisclaimer: z.string(),
  followUpPlanDays: z.number().int(),
  followUpFreeCalls: z.number().int(),
  consultationTimeoutSeconds: z.number().int(),
  platformCommissionBps: bpsSchema,
});

/**
 * Every field an admin may change. **`emergencyDisclaimer` is deliberately absent**
 * — it is regulatory copy under the Telemedicine Practice Guidelines 2020, it is
 * translated with the rest of the UI, and softening it should be a reviewed code
 * change rather than a text box. It is returned by `Settings` so both clients show
 * one wording; it is not accepted here.
 */
export const settingsInputSchema = z.object({
  supportPhone: z.string().optional(),
  supportEmail: z.string().email().optional(),
  deliveryFee: paiseSchema.optional(),
  freeDeliveryThreshold: paiseSchema.optional(),
  followUpPlanDays: z.number().int().min(1).optional(),
  followUpFreeCalls: z.number().int().min(0).optional(),
  consultationTimeoutSeconds: z.number().int().min(10).optional(),
  platformCommissionBps: bpsSchema.optional(),
});

export const adminDashboardSchema = z.object({
  consultationsToday: z.number().int(),
  ordersToday: z.number().int(),
  revenueToday: paiseSchema,
  pendingVerifications: z.number().int(),
  lowStockCount: z.number().int(),
  stuckConsultations: z.number().int().optional(),
});

export const adminCreateDoctorRequestSchema = z.object({
  name: z.string().min(1).max(120),
  phone: z.string().regex(new RegExp("^\\+91[6-9][0-9]{9}$")),
  email: z.string().email().optional(),
  registrationNumber: z.string().min(1),
  registrationCouncil: z.string().min(1),
  qualifications: z.array(z.string()).optional(),
  specialisations: z.array(z.string()).optional(),
  languages: z.array(z.string()).optional(),
  experienceYears: z.number().int().min(0).optional(),
  city: z.string().optional(),
  state: z.string().optional(),
  consultationFee: paiseSchema,
});

export const adminUpdateDoctorRequestSchema = z.object({
  verificationStatus: verificationStatusSchema.optional(),
  note: z.string().max(500).optional(),
  userStatus: userStatusSchema.optional(),
  registrationNumber: z.string().min(1).max(60).optional(),
  registrationCouncil: z.string().max(120).optional(),
});

export const adminNoteRequestSchema = z.object({
  note: z.string().max(500).optional(),
});

export const analyticsPointSchema = z.object({
  label: z.string(),
  value: z.number(),
});

export const analyticsReportSchema = z.object({
  metric: analyticsMetricSchema,
  total: z.number(),
  series: z.array(analyticsPointSchema),
});

export const patientDemographicsSchema = z.object({
  patientId: objectIdSchema,
  name: z.string(),
  age: z.number().int().nullable().optional(),
  gender: genderSchema.optional(),
  phone: z.string().nullable().optional(),
  occupation: z.string().nullable().optional(),
  allergies: z.array(z.string()),
});

export const patientHistoryDiagnosisSchema = z.object({
  name: z.string(),
  code: z.string().nullable().optional(),
});

export const patientHistoryConsultationSchema = z.object({
  id: objectIdSchema,
  at: z.string().datetime({ offset: true }),
  status: consultationStatusSchema,
  type: consultationTypeSchema,
  doctorName: z.string(),
  mine: z.boolean(),
  chiefComplaint: z.string().nullable().optional(),
  findings: z.string().nullable().optional(),
  prakriti: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
  diagnoses: z.array(patientHistoryDiagnosisSchema),
});

export const patientHistoryPrescriptionSchema = z.object({
  id: objectIdSchema,
  at: z.string().datetime({ offset: true }),
  doctorName: z.string(),
  mine: z.boolean(),
  consultationId: objectIdSchema.optional(),
  superseded: z.boolean().optional(),
  advice: z.string().nullable().optional(),
  medicines: z.array(prescriptionMedicineSchema),
});

export const patientContextTotalsSchema = z.object({
  consultations: z.number().int(),
  withMe: z.number().int(),
  prescriptions: z.number().int(),
  firstSeenAt: z.string().datetime({ offset: true }).nullable().optional(),
  lastSeenAt: z.string().datetime({ offset: true }).nullable().optional(),
});

export const patientContextSchema = z.object({
  patient: patientDemographicsSchema,
  consultations: z.array(patientHistoryConsultationSchema),
  prescriptions: z.array(patientHistoryPrescriptionSchema),
  reports: z.array(medicalReportSchema),
  totals: patientContextTotalsSchema,
});

export const doctorPatientSummarySchema = z.object({
  patientId: objectIdSchema,
  name: z.string(),
  age: z.number().int().nullable().optional(),
  gender: genderSchema.optional(),
  consultations: z.number().int(),
  lastConsultationAt: z.string().datetime({ offset: true }),
  lastConsultationId: objectIdSchema.optional(),
  lastDiagnosis: z.string().nullable().optional(),
  prescriptions: z.number().int().optional(),
});

export const doctorPatientListSchema = z.object({
  data: z.array(doctorPatientSummarySchema),
  meta: paginationMetaSchema,
});

/**
 * One prescribed medicine, priced live against today's catalogue. A medicine we do
 * not stock is returned with `available: false` rather than omitted — the patient
 * needs to see the whole prescription, and silently dropping a line would make the
 * buy screen disagree with the document their Vaidya wrote.
 */
export const purchasableMedicineSchema = z.object({
  name: z.string(),
  productId: objectIdSchema.optional(),
  slug: z.string().nullable().optional(),
  image: z.string().nullable().optional(),
  dosage: z.string().nullable().optional(),
  timing: z.string().nullable().optional(),
  durationDays: z.number().int().nullable().optional(),
  quantity: z.number().int(),
  unitPrice: paiseSchema.optional(),
  mrp: paiseSchema.optional(),
  lineTotal: paiseSchema.optional(),
  stock: z.number().int().nullable().optional(),
  inStock: z.boolean(),
  available: z.boolean(),
  requiresPrescription: z.boolean(),
});

export const purchasablePrescriptionSchema = z.object({
  prescriptionId: objectIdSchema,
  superseded: z.boolean().optional(),
  items: z.array(purchasableMedicineSchema),
  purchasableTotal: paiseSchema,
  anyPurchasable: z.boolean(),
});

export const franchiseStatusSchema = z.enum([
  "active",
  "inactive",
]);

/**
 * An admin-managed directory record. Franchises do **not** own doctors, hold
 * revenue, fulfil orders, or have logins in this phase — deliberately, so the
 * hierarchy can be established before any business logic is hung off it.
 */
export const franchiseSchema = z.object({
  id: objectIdSchema,
  name: z.string(),
  code: z.string().nullable().optional(),
  state: z.string(),
  district: z.string(),
  addressLine1: z.string().nullable().optional(),
  addressLine2: z.string().nullable().optional(),
  city: z.string().nullable().optional(),
  pincode: z.string().nullable().optional(),
  contactPerson: z.string().nullable().optional(),
  contactPhone: z.string().nullable().optional(),
  contactEmail: z.string().nullable().optional(),
  registrationNumber: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
  status: franchiseStatusSchema,
  createdAt: z.string().datetime({ offset: true }),
});

export const franchiseListSchema = z.object({
  data: z.array(franchiseSchema),
  meta: paginationMetaSchema,
});

export const franchiseInputSchema = z.object({
  name: z.string().min(1).max(160),
  code: z.string().max(40).optional(),
  state: z.string().min(1).max(80),
  district: z.string().min(1).max(80),
  addressLine1: z.string().max(200).optional(),
  addressLine2: z.string().max(200).optional(),
  city: z.string().max(80).optional(),
  pincode: z.string().max(10).optional(),
  contactPerson: z.string().max(120).optional(),
  contactPhone: z.string().max(20).optional(),
  contactEmail: z.string().max(160).optional(),
  registrationNumber: z.string().max(60).optional(),
  notes: z.string().max(1000).optional(),
  status: franchiseStatusSchema.optional(),
});

/** The values actually present, so a filter cannot promise an empty page. */
export const franchiseFacetsSchema = z.object({
  states: z.array(z.string()),
  districts: z.array(z.string()),
});

export const landingBannerSchema = z.object({
  id: objectIdSchema,
  title: z.string(),
  subtitle: z.string().nullable().optional(),
  description: z.string().nullable().optional(),
  imageUrl: z.string().nullable().optional(),
  imageObjectKey: z.string().nullable().optional(),
  imageAlt: z.string().nullable().optional(),
  ctaLabel: z.string().nullable().optional(),
  ctaHref: z.string().nullable().optional(),
  startsAt: z.string().datetime({ offset: true }),
  endsAt: z.string().datetime({ offset: true }).nullable().optional(),
  isActive: z.boolean(),
  priority: z.number().int(),
  live: z.boolean().optional(),
  createdAt: z.string().datetime({ offset: true }),
});

export const landingBannerListSchema = z.object({
  data: z.array(landingBannerSchema),
  meta: paginationMetaSchema,
});

export const landingBannerInputSchema = z.object({
  title: z.string().min(1).max(120),
  subtitle: z.string().max(200).optional(),
  description: z.string().max(500).optional(),
  imageObjectKey: z.string().max(300).optional(),
  imageAlt: z.string().max(200).optional(),
  ctaLabel: z.string().max(60).optional(),
  ctaHref: z.string().max(300).optional(),
  startsAt: z.string().datetime({ offset: true }),
  endsAt: z.string().datetime({ offset: true }).optional(),
  isActive: z.boolean().optional(),
  priority: z.number().int().min(0).max(999).optional(),
});

/**
 * A closed set. The landing page has these six configurable surfaces and adding a
 * seventh is a code change — an open-ended key would let an admin create a section
 * nothing renders, which looks like a broken save.
 */
export const landingSectionKeySchema = z.enum([
  "hero",
  "about",
  "essential_consult",
  "essential_prescription",
  "essential_medicines",
  "closing",
]);

/**
 * An **override layer**. Every field is nullable and null means "use the built-in
 * copy from the message files" — so the CMS changes what somebody wants changed
 * and leaves translation a translation job rather than a data-entry one.
 */
export const landingSectionSchema = z.object({
  key: landingSectionKeySchema,
  mediaUrl: z.string().nullable().optional(),
  mediaObjectKey: z.string().nullable().optional(),
  mediaAlt: z.string().nullable().optional(),
  headline: z.string().nullable().optional(),
  subheadline: z.string().nullable().optional(),
  ctaLabel: z.string().nullable().optional(),
  ctaHref: z.string().nullable().optional(),
  updatedAt: z.string().datetime({ offset: true }).nullable().optional(),
});

export const landingSectionListSchema = z.object({
  data: z.array(landingSectionSchema),
});

export const landingSectionInputSchema = z.object({
  mediaObjectKey: z.string().max(300).nullable().optional(),
  mediaAlt: z.string().max(200).nullable().optional(),
  headline: z.string().max(160).nullable().optional(),
  subheadline: z.string().max(300).nullable().optional(),
  ctaLabel: z.string().max(60).nullable().optional(),
  ctaHref: z.string().max(300).nullable().optional(),
});

/**
 * Both halves in one cacheable call. The landing page is the most-hit page on the
 * site and two round trips for content that changes twice a month would be waste.
 */
export const landingContentSchema = z.object({
  sections: z.array(landingSectionSchema),
  banners: z.array(landingBannerSchema),
});

export const presenceHeartbeatEventSchema = z.object({
  at: z.string().datetime({ offset: true }).optional(),
});

export const consultationWatchEventSchema = z.object({
  consultationId: objectIdSchema,
});

export const consultationIdEventSchema = z.object({
  consultationId: objectIdSchema,
});

export const consultationRingEventSchema = z.object({
  consultationId: objectIdSchema,
  patientName: z.string(),
  symptoms: z.string().optional(),
  fee: paiseSchema,
  expiresAt: z.string().datetime({ offset: true }),
});

export const consultationAcceptedEventSchema = z.object({
  consultationId: objectIdSchema,
  roomId: z.string(),
});

export const consultationRejectedEventSchema = z.object({
  consultationId: objectIdSchema,
  reason: z.string().nullable().optional(),
});

export const consultationCancelledEventSchema = z.object({
  consultationId: objectIdSchema,
  by: cancelledBySchema,
});

export const consultationParticipantEventSchema = z.object({
  consultationId: objectIdSchema,
  role: userRoleSchema,
});

export const presenceUpdateEventSchema = z.object({
  doctorId: objectIdSchema,
  status: presenceStatusSchema,
});

export const orderStatusEventSchema = z.object({
  orderId: objectIdSchema,
  status: orderStatusSchema,
});

export const notificationEventSchema = z.object({
  notification: notificationSchema,
});

// --- drift guards -----------------------------------------------------------
// Each line fails to compile if the schema and the model disagree.
const _exactObjectId: Exact<z.infer<typeof objectIdSchema>, models.ObjectId> = true;
const _exactPaise: Exact<z.infer<typeof paiseSchema>, models.Paise> = true;
const _exactBps: Exact<z.infer<typeof bpsSchema>, models.Bps> = true;
const _exactDeletionRequestStatus: Exact<z.infer<typeof deletionRequestStatusSchema>, models.DeletionRequestStatus> = true;
const _exactDeletionRequest: Exact<z.infer<typeof deletionRequestSchema>, models.DeletionRequest> = true;
const _exactDeletionRequestInput: Exact<z.infer<typeof deletionRequestInputSchema>, models.DeletionRequestInput> = true;
const _exactDeletionRequestEnvelope: Exact<z.infer<typeof deletionRequestEnvelopeSchema>, models.DeletionRequestEnvelope> = true;
const _exactDeletionRequestList: Exact<z.infer<typeof deletionRequestListSchema>, models.DeletionRequestList> = true;
const _exactDeletionAction: Exact<z.infer<typeof deletionActionSchema>, models.DeletionAction> = true;
const _exactDeletionActionInput: Exact<z.infer<typeof deletionActionInputSchema>, models.DeletionActionInput> = true;
const _exactDataExportFileKind: Exact<z.infer<typeof dataExportFileKindSchema>, models.DataExportFileKind> = true;
const _exactDataExportFile: Exact<z.infer<typeof dataExportFileSchema>, models.DataExportFile> = true;
const _exactConsentRecord: Exact<z.infer<typeof consentRecordSchema>, models.ConsentRecord> = true;
const _exactUserRole: Exact<z.infer<typeof userRoleSchema>, models.UserRole> = true;
const _exactGender: Exact<z.infer<typeof genderSchema>, models.Gender> = true;
const _exactAddress: Exact<z.infer<typeof addressSchema>, models.Address> = true;
const _exactUserStatus: Exact<z.infer<typeof userStatusSchema>, models.UserStatus> = true;
const _exactUser: Exact<z.infer<typeof userSchema>, models.User> = true;
const _exactConsultationType: Exact<z.infer<typeof consultationTypeSchema>, models.ConsultationType> = true;
const _exactConsultationStatus: Exact<z.infer<typeof consultationStatusSchema>, models.ConsultationStatus> = true;
const _exactConsultationTimestamps: Exact<z.infer<typeof consultationTimestampsSchema>, models.ConsultationTimestamps> = true;
const _exactConsultationParticipants: Exact<z.infer<typeof consultationParticipantsSchema>, models.ConsultationParticipants> = true;
const _exactConsultationFailureReason: Exact<z.infer<typeof consultationFailureReasonSchema>, models.ConsultationFailureReason> = true;
const _exactCancelledBy: Exact<z.infer<typeof cancelledBySchema>, models.CancelledBy> = true;
const _exactConsultationSnapshot: Exact<z.infer<typeof consultationSnapshotSchema>, models.ConsultationSnapshot> = true;
const _exactConsultation: Exact<z.infer<typeof consultationSchema>, models.Consultation> = true;
const _exactPrescriptionKind: Exact<z.infer<typeof prescriptionKindSchema>, models.PrescriptionKind> = true;
const _exactProductForm: Exact<z.infer<typeof productFormSchema>, models.ProductForm> = true;
const _exactPrescriptionMedicine: Exact<z.infer<typeof prescriptionMedicineSchema>, models.PrescriptionMedicine> = true;
const _exactPrescriptionSnapshot: Exact<z.infer<typeof prescriptionSnapshotSchema>, models.PrescriptionSnapshot> = true;
const _exactPrescription: Exact<z.infer<typeof prescriptionSchema>, models.Prescription> = true;
const _exactMedicalReport: Exact<z.infer<typeof medicalReportSchema>, models.MedicalReport> = true;
const _exactOrderItem: Exact<z.infer<typeof orderItemSchema>, models.OrderItem> = true;
const _exactOrderAddress: Exact<z.infer<typeof orderAddressSchema>, models.OrderAddress> = true;
const _exactOrderAmounts: Exact<z.infer<typeof orderAmountsSchema>, models.OrderAmounts> = true;
const _exactOrderStatus: Exact<z.infer<typeof orderStatusSchema>, models.OrderStatus> = true;
const _exactOrderTimelineEntry: Exact<z.infer<typeof orderTimelineEntrySchema>, models.OrderTimelineEntry> = true;
const _exactOrderDelivery: Exact<z.infer<typeof orderDeliverySchema>, models.OrderDelivery> = true;
const _exactOrder: Exact<z.infer<typeof orderSchema>, models.Order> = true;
const _exactNotificationChannel: Exact<z.infer<typeof notificationChannelSchema>, models.NotificationChannel> = true;
const _exactNotificationChannelStatus: Exact<z.infer<typeof notificationChannelStatusSchema>, models.NotificationChannelStatus> = true;
const _exactNotificationChannelState: Exact<z.infer<typeof notificationChannelStateSchema>, models.NotificationChannelState> = true;
const _exactNotification: Exact<z.infer<typeof notificationSchema>, models.Notification> = true;
const _exactMedicineReminderSource: Exact<z.infer<typeof medicineReminderSourceSchema>, models.MedicineReminderSource> = true;
const _exactReminderSnapshot: Exact<z.infer<typeof reminderSnapshotSchema>, models.ReminderSnapshot> = true;
const _exactReminderStatus: Exact<z.infer<typeof reminderStatusSchema>, models.ReminderStatus> = true;
const _exactMedicineReminder: Exact<z.infer<typeof medicineReminderSchema>, models.MedicineReminder> = true;
const _exactDoseStatus: Exact<z.infer<typeof doseStatusSchema>, models.DoseStatus> = true;
const _exactDoseLog: Exact<z.infer<typeof doseLogSchema>, models.DoseLog> = true;
const _exactDataExport: Exact<z.infer<typeof dataExportSchema>, models.DataExport> = true;
const _exactErrorDetail: Exact<z.infer<typeof errorDetailSchema>, models.ErrorDetail> = true;
const _exactErrorEnvelope: Exact<z.infer<typeof errorEnvelopeSchema>, models.ErrorEnvelope> = true;
const _exactAcknowledgement: Exact<z.infer<typeof acknowledgementSchema>, models.Acknowledgement> = true;
const _exactCountResponse: Exact<z.infer<typeof countResponseSchema>, models.CountResponse> = true;
const _exactSignedUrl: Exact<z.infer<typeof signedUrlSchema>, models.SignedUrl> = true;
const _exactPaginationMeta: Exact<z.infer<typeof paginationMetaSchema>, models.PaginationMeta> = true;
const _exactHealthStatus: Exact<z.infer<typeof healthStatusSchema>, models.HealthStatus> = true;
const _exactDependencyStatus: Exact<z.infer<typeof dependencyStatusSchema>, models.DependencyStatus> = true;
const _exactHealthReport: Exact<z.infer<typeof healthReportSchema>, models.HealthReport> = true;
const _exactDevicePlatform: Exact<z.infer<typeof devicePlatformSchema>, models.DevicePlatform> = true;
const _exactVerificationStatus: Exact<z.infer<typeof verificationStatusSchema>, models.VerificationStatus> = true;
const _exactPresenceStatus: Exact<z.infer<typeof presenceStatusSchema>, models.PresenceStatus> = true;
const _exactFollowUpPlanStatus: Exact<z.infer<typeof followUpPlanStatusSchema>, models.FollowUpPlanStatus> = true;
const _exactDoseLogAction: Exact<z.infer<typeof doseLogActionSchema>, models.DoseLogAction> = true;
const _exactProductCategory: Exact<z.infer<typeof productCategorySchema>, models.ProductCategory> = true;
const _exactPaymentStatus: Exact<z.infer<typeof paymentStatusSchema>, models.PaymentStatus> = true;
const _exactPaymentPurpose: Exact<z.infer<typeof paymentPurposeSchema>, models.PaymentPurpose> = true;
const _exactConsultationPaymentPurpose: Exact<z.infer<typeof consultationPaymentPurposeSchema>, models.ConsultationPaymentPurpose> = true;
const _exactRefundStatus: Exact<z.infer<typeof refundStatusSchema>, models.RefundStatus> = true;
const _exactRefundReason: Exact<z.infer<typeof refundReasonSchema>, models.RefundReason> = true;
const _exactReviewStatus: Exact<z.infer<typeof reviewStatusSchema>, models.ReviewStatus> = true;
const _exactDoctorSort: Exact<z.infer<typeof doctorSortSchema>, models.DoctorSort> = true;
const _exactProductSort: Exact<z.infer<typeof productSortSchema>, models.ProductSort> = true;
const _exactAnalyticsMetric: Exact<z.infer<typeof analyticsMetricSchema>, models.AnalyticsMetric> = true;
const _exactRazorpayEventType: Exact<z.infer<typeof razorpayEventTypeSchema>, models.RazorpayEventType> = true;
const _exactAddressInput: Exact<z.infer<typeof addressInputSchema>, models.AddressInput> = true;
const _exactAddressList: Exact<z.infer<typeof addressListSchema>, models.AddressList> = true;
const _exactDoctorRating: Exact<z.infer<typeof doctorRatingSchema>, models.DoctorRating> = true;
const _exactDoctorProfile: Exact<z.infer<typeof doctorProfileSchema>, models.DoctorProfile> = true;
const _exactCurrentUser: Exact<z.infer<typeof currentUserSchema>, models.CurrentUser> = true;
const _exactUpdateProfileRequest: Exact<z.infer<typeof updateProfileRequestSchema>, models.UpdateProfileRequest> = true;
const _exactCreateSessionRequest: Exact<z.infer<typeof createSessionRequestSchema>, models.CreateSessionRequest> = true;
const _exactLoginRequest: Exact<z.infer<typeof loginRequestSchema>, models.LoginRequest> = true;
const _exactRegisterRequest: Exact<z.infer<typeof registerRequestSchema>, models.RegisterRequest> = true;
const _exactPayoutDetailsMethod: Exact<z.infer<typeof payoutDetailsMethodSchema>, models.PayoutDetailsMethod> = true;
const _exactPayoutDetailsInput: Exact<z.infer<typeof payoutDetailsInputSchema>, models.PayoutDetailsInput> = true;
const _exactDoctorDocumentInput: Exact<z.infer<typeof doctorDocumentInputSchema>, models.DoctorDocumentInput> = true;
const _exactRegisterDoctorRequest: Exact<z.infer<typeof registerDoctorRequestSchema>, models.RegisterDoctorRequest> = true;
const _exactRegisterDoctorResponse: Exact<z.infer<typeof registerDoctorResponseSchema>, models.RegisterDoctorResponse> = true;
const _exactRefreshRequest: Exact<z.infer<typeof refreshRequestSchema>, models.RefreshRequest> = true;
const _exactLogoutRequest: Exact<z.infer<typeof logoutRequestSchema>, models.LogoutRequest> = true;
const _exactSessionResponse: Exact<z.infer<typeof sessionResponseSchema>, models.SessionResponse> = true;
const _exactDeviceTokenInput: Exact<z.infer<typeof deviceTokenInputSchema>, models.DeviceTokenInput> = true;
const _exactStartOtpRequest: Exact<z.infer<typeof startOtpRequestSchema>, models.StartOtpRequest> = true;
const _exactStartOtpResponse: Exact<z.infer<typeof startOtpResponseSchema>, models.StartOtpResponse> = true;
const _exactUploadPurpose: Exact<z.infer<typeof uploadPurposeSchema>, models.UploadPurpose> = true;
const _exactSignUploadRequest: Exact<z.infer<typeof signUploadRequestSchema>, models.SignUploadRequest> = true;
const _exactApplicationUploadPurpose: Exact<z.infer<typeof applicationUploadPurposeSchema>, models.ApplicationUploadPurpose> = true;
const _exactSignApplicationUploadRequest: Exact<z.infer<typeof signApplicationUploadRequestSchema>, models.SignApplicationUploadRequest> = true;
const _exactSignedUpload: Exact<z.infer<typeof signedUploadSchema>, models.SignedUpload> = true;
const _exactDoctorList: Exact<z.infer<typeof doctorListSchema>, models.DoctorList> = true;
const _exactAvailabilitySlot: Exact<z.infer<typeof availabilitySlotSchema>, models.AvailabilitySlot> = true;
const _exactWeeklyAvailability: Exact<z.infer<typeof weeklyAvailabilitySchema>, models.WeeklyAvailability> = true;
const _exactAvailabilityOverride: Exact<z.infer<typeof availabilityOverrideSchema>, models.AvailabilityOverride> = true;
const _exactDoctorAvailability: Exact<z.infer<typeof doctorAvailabilitySchema>, models.DoctorAvailability> = true;
const _exactDoctorAvailabilityInput: Exact<z.infer<typeof doctorAvailabilityInputSchema>, models.DoctorAvailabilityInput> = true;
const _exactDoctorPresence: Exact<z.infer<typeof doctorPresenceSchema>, models.DoctorPresence> = true;
const _exactPresenceUpdateRequest: Exact<z.infer<typeof presenceUpdateRequestSchema>, models.PresenceUpdateRequest> = true;
const _exactUpdateDoctorProfileRequest: Exact<z.infer<typeof updateDoctorProfileRequestSchema>, models.UpdateDoctorProfileRequest> = true;
const _exactAvailableSlot: Exact<z.infer<typeof availableSlotSchema>, models.AvailableSlot> = true;
const _exactDoctorDocument: Exact<z.infer<typeof doctorDocumentSchema>, models.DoctorDocument> = true;
const _exactDoctorProfileChangeStatus: Exact<z.infer<typeof doctorProfileChangeStatusSchema>, models.DoctorProfileChangeStatus> = true;
const _exactDoctorProfileChangeFields: Exact<z.infer<typeof doctorProfileChangeFieldsSchema>, models.DoctorProfileChangeFields> = true;
const _exactDoctorProfileChange: Exact<z.infer<typeof doctorProfileChangeSchema>, models.DoctorProfileChange> = true;
const _exactDoctorProfileChangeList: Exact<z.infer<typeof doctorProfileChangeListSchema>, models.DoctorProfileChangeList> = true;
const _exactReviewProfileChangeRequest: Exact<z.infer<typeof reviewProfileChangeRequestSchema>, models.ReviewProfileChangeRequest> = true;
const _exactPayoutDetailsSummary: Exact<z.infer<typeof payoutDetailsSummarySchema>, models.PayoutDetailsSummary> = true;
const _exactPayoutDetailsFull: Exact<z.infer<typeof payoutDetailsFullSchema>, models.PayoutDetailsFull> = true;
const _exactDoctorConsentRecord: Exact<z.infer<typeof doctorConsentRecordSchema>, models.DoctorConsentRecord> = true;
const _exactAdminDoctorDetail: Exact<z.infer<typeof adminDoctorDetailSchema>, models.AdminDoctorDetail> = true;
const _exactPublicDoctorDetail: Exact<z.infer<typeof publicDoctorDetailSchema>, models.PublicDoctorDetail> = true;
const _exactDoctorDashboard: Exact<z.infer<typeof doctorDashboardSchema>, models.DoctorDashboard> = true;
const _exactEarningsPayoutStatus: Exact<z.infer<typeof earningsPayoutStatusSchema>, models.EarningsPayoutStatus> = true;
const _exactEarningsLine: Exact<z.infer<typeof earningsLineSchema>, models.EarningsLine> = true;
const _exactEarningsSummary: Exact<z.infer<typeof earningsSummarySchema>, models.EarningsSummary> = true;
const _exactEarningsBucket: Exact<z.infer<typeof earningsBucketSchema>, models.EarningsBucket> = true;
const _exactEarningsReport: Exact<z.infer<typeof earningsReportSchema>, models.EarningsReport> = true;
const _exactPayoutStatus: Exact<z.infer<typeof payoutStatusSchema>, models.PayoutStatus> = true;
const _exactPayoutMethod: Exact<z.infer<typeof payoutMethodSchema>, models.PayoutMethod> = true;
const _exactDoctorPayout: Exact<z.infer<typeof doctorPayoutSchema>, models.DoctorPayout> = true;
const _exactDoctorPayoutList: Exact<z.infer<typeof doctorPayoutListSchema>, models.DoctorPayoutList> = true;
const _exactCreatePayoutRequest: Exact<z.infer<typeof createPayoutRequestSchema>, models.CreatePayoutRequest> = true;
const _exactUpdatePayoutRequest: Exact<z.infer<typeof updatePayoutRequestSchema>, models.UpdatePayoutRequest> = true;
const _exactPayoutSummaryRow: Exact<z.infer<typeof payoutSummaryRowSchema>, models.PayoutSummaryRow> = true;
const _exactPayoutSummary: Exact<z.infer<typeof payoutSummarySchema>, models.PayoutSummary> = true;
const _exactConsultationList: Exact<z.infer<typeof consultationListSchema>, models.ConsultationList> = true;
const _exactEligibilityRequest: Exact<z.infer<typeof eligibilityRequestSchema>, models.EligibilityRequest> = true;
const _exactEligibilityResponse: Exact<z.infer<typeof eligibilityResponseSchema>, models.EligibilityResponse> = true;
const _exactCreateConsultationRequest: Exact<z.infer<typeof createConsultationRequestSchema>, models.CreateConsultationRequest> = true;
const _exactRejectConsultationRequest: Exact<z.infer<typeof rejectConsultationRequestSchema>, models.RejectConsultationRequest> = true;
const _exactCancelConsultationRequest: Exact<z.infer<typeof cancelConsultationRequestSchema>, models.CancelConsultationRequest> = true;
const _exactReportFailureRequest: Exact<z.infer<typeof reportFailureRequestSchema>, models.ReportFailureRequest> = true;
const _exactJoinResponse: Exact<z.infer<typeof joinResponseSchema>, models.JoinResponse> = true;
const _exactDiagnosis: Exact<z.infer<typeof diagnosisSchema>, models.Diagnosis> = true;
const _exactConsultationNotes: Exact<z.infer<typeof consultationNotesSchema>, models.ConsultationNotes> = true;
const _exactConsultationNotesInput: Exact<z.infer<typeof consultationNotesInputSchema>, models.ConsultationNotesInput> = true;
const _exactDiagnosisHistoryEntry: Exact<z.infer<typeof diagnosisHistoryEntrySchema>, models.DiagnosisHistoryEntry> = true;
const _exactDiagnosisHistoryList: Exact<z.infer<typeof diagnosisHistoryListSchema>, models.DiagnosisHistoryList> = true;
const _exactPrescriptionList: Exact<z.infer<typeof prescriptionListSchema>, models.PrescriptionList> = true;
const _exactCreatePrescriptionRequest: Exact<z.infer<typeof createPrescriptionRequestSchema>, models.CreatePrescriptionRequest> = true;
const _exactUploadPrescriptionRequest: Exact<z.infer<typeof uploadPrescriptionRequestSchema>, models.UploadPrescriptionRequest> = true;
const _exactRegisterReportRequest: Exact<z.infer<typeof registerReportRequestSchema>, models.RegisterReportRequest> = true;
const _exactMedicalReportList: Exact<z.infer<typeof medicalReportListSchema>, models.MedicalReportList> = true;
const _exactFollowUpPlan: Exact<z.infer<typeof followUpPlanSchema>, models.FollowUpPlan> = true;
const _exactFollowUpPlanList: Exact<z.infer<typeof followUpPlanListSchema>, models.FollowUpPlanList> = true;
const _exactMedicineReminderList: Exact<z.infer<typeof medicineReminderListSchema>, models.MedicineReminderList> = true;
const _exactCreateMedicineReminderRequest: Exact<z.infer<typeof createMedicineReminderRequestSchema>, models.CreateMedicineReminderRequest> = true;
const _exactMedicineReminderInput: Exact<z.infer<typeof medicineReminderInputSchema>, models.MedicineReminderInput> = true;
const _exactDoseLogList: Exact<z.infer<typeof doseLogListSchema>, models.DoseLogList> = true;
const _exactLogDoseRequest: Exact<z.infer<typeof logDoseRequestSchema>, models.LogDoseRequest> = true;
const _exactAdherenceSummary: Exact<z.infer<typeof adherenceSummarySchema>, models.AdherenceSummary> = true;
const _exactProduct: Exact<z.infer<typeof productSchema>, models.Product> = true;
const _exactProductList: Exact<z.infer<typeof productListSchema>, models.ProductList> = true;
const _exactProductInput: Exact<z.infer<typeof productInputSchema>, models.ProductInput> = true;
const _exactStockAdjustmentRequest: Exact<z.infer<typeof stockAdjustmentRequestSchema>, models.StockAdjustmentRequest> = true;
const _exactFacetEntry: Exact<z.infer<typeof facetEntrySchema>, models.FacetEntry> = true;
const _exactFacetList: Exact<z.infer<typeof facetListSchema>, models.FacetList> = true;
const _exactCartItem: Exact<z.infer<typeof cartItemSchema>, models.CartItem> = true;
const _exactCart: Exact<z.infer<typeof cartSchema>, models.Cart> = true;
const _exactCartItemInput: Exact<z.infer<typeof cartItemInputSchema>, models.CartItemInput> = true;
const _exactCartItemQuantityInput: Exact<z.infer<typeof cartItemQuantityInputSchema>, models.CartItemQuantityInput> = true;
const _exactCheckoutQuoteRequest: Exact<z.infer<typeof checkoutQuoteRequestSchema>, models.CheckoutQuoteRequest> = true;
const _exactCheckoutQuote: Exact<z.infer<typeof checkoutQuoteSchema>, models.CheckoutQuote> = true;
const _exactCheckoutOrderRequest: Exact<z.infer<typeof checkoutOrderRequestSchema>, models.CheckoutOrderRequest> = true;
const _exactPaymentOrderResponse: Exact<z.infer<typeof paymentOrderResponseSchema>, models.PaymentOrderResponse> = true;
const _exactCheckoutOrderResponse: Exact<z.infer<typeof checkoutOrderResponseSchema>, models.CheckoutOrderResponse> = true;
const _exactOrderList: Exact<z.infer<typeof orderListSchema>, models.OrderList> = true;
const _exactCancelOrderRequest: Exact<z.infer<typeof cancelOrderRequestSchema>, models.CancelOrderRequest> = true;
const _exactUpdateOrderStatusRequest: Exact<z.infer<typeof updateOrderStatusRequestSchema>, models.UpdateOrderStatusRequest> = true;
const _exactCreatePaymentOrderRequest: Exact<z.infer<typeof createPaymentOrderRequestSchema>, models.CreatePaymentOrderRequest> = true;
const _exactVerifyPaymentRequest: Exact<z.infer<typeof verifyPaymentRequestSchema>, models.VerifyPaymentRequest> = true;
const _exactSimulateSandboxPaymentCaptureRequest: Exact<z.infer<typeof simulateSandboxPaymentCaptureRequestSchema>, models.SimulateSandboxPaymentCaptureRequest> = true;
const _exactVerifyPaymentResponse: Exact<z.infer<typeof verifyPaymentResponseSchema>, models.VerifyPaymentResponse> = true;
const _exactPayment: Exact<z.infer<typeof paymentSchema>, models.Payment> = true;
const _exactRazorpayWebhookEvent: Exact<z.infer<typeof razorpayWebhookEventSchema>, models.RazorpayWebhookEvent> = true;
const _exactRefund: Exact<z.infer<typeof refundSchema>, models.Refund> = true;
const _exactCreateRefundRequest: Exact<z.infer<typeof createRefundRequestSchema>, models.CreateRefundRequest> = true;
const _exactReview: Exact<z.infer<typeof reviewSchema>, models.Review> = true;
const _exactReviewList: Exact<z.infer<typeof reviewListSchema>, models.ReviewList> = true;
const _exactCreateReviewRequest: Exact<z.infer<typeof createReviewRequestSchema>, models.CreateReviewRequest> = true;
const _exactModerateReviewRequest: Exact<z.infer<typeof moderateReviewRequestSchema>, models.ModerateReviewRequest> = true;
const _exactNotificationList: Exact<z.infer<typeof notificationListSchema>, models.NotificationList> = true;
const _exactMarkReadRequest: Exact<z.infer<typeof markReadRequestSchema>, models.MarkReadRequest> = true;
const _exactNotificationPreferences: Exact<z.infer<typeof notificationPreferencesSchema>, models.NotificationPreferences> = true;
const _exactNotificationPreferenceInput: Exact<z.infer<typeof notificationPreferenceInputSchema>, models.NotificationPreferenceInput> = true;
const _exactAuditLog: Exact<z.infer<typeof auditLogSchema>, models.AuditLog> = true;
const _exactAuditLogList: Exact<z.infer<typeof auditLogListSchema>, models.AuditLogList> = true;
const _exactPublicSettings: Exact<z.infer<typeof publicSettingsSchema>, models.PublicSettings> = true;
const _exactSettings: Exact<z.infer<typeof settingsSchema>, models.Settings> = true;
const _exactSettingsInput: Exact<z.infer<typeof settingsInputSchema>, models.SettingsInput> = true;
const _exactAdminDashboard: Exact<z.infer<typeof adminDashboardSchema>, models.AdminDashboard> = true;
const _exactAdminCreateDoctorRequest: Exact<z.infer<typeof adminCreateDoctorRequestSchema>, models.AdminCreateDoctorRequest> = true;
const _exactAdminUpdateDoctorRequest: Exact<z.infer<typeof adminUpdateDoctorRequestSchema>, models.AdminUpdateDoctorRequest> = true;
const _exactAdminNoteRequest: Exact<z.infer<typeof adminNoteRequestSchema>, models.AdminNoteRequest> = true;
const _exactAnalyticsPoint: Exact<z.infer<typeof analyticsPointSchema>, models.AnalyticsPoint> = true;
const _exactAnalyticsReport: Exact<z.infer<typeof analyticsReportSchema>, models.AnalyticsReport> = true;
const _exactPatientDemographics: Exact<z.infer<typeof patientDemographicsSchema>, models.PatientDemographics> = true;
const _exactPatientHistoryDiagnosis: Exact<z.infer<typeof patientHistoryDiagnosisSchema>, models.PatientHistoryDiagnosis> = true;
const _exactPatientHistoryConsultation: Exact<z.infer<typeof patientHistoryConsultationSchema>, models.PatientHistoryConsultation> = true;
const _exactPatientHistoryPrescription: Exact<z.infer<typeof patientHistoryPrescriptionSchema>, models.PatientHistoryPrescription> = true;
const _exactPatientContextTotals: Exact<z.infer<typeof patientContextTotalsSchema>, models.PatientContextTotals> = true;
const _exactPatientContext: Exact<z.infer<typeof patientContextSchema>, models.PatientContext> = true;
const _exactDoctorPatientSummary: Exact<z.infer<typeof doctorPatientSummarySchema>, models.DoctorPatientSummary> = true;
const _exactDoctorPatientList: Exact<z.infer<typeof doctorPatientListSchema>, models.DoctorPatientList> = true;
const _exactPurchasableMedicine: Exact<z.infer<typeof purchasableMedicineSchema>, models.PurchasableMedicine> = true;
const _exactPurchasablePrescription: Exact<z.infer<typeof purchasablePrescriptionSchema>, models.PurchasablePrescription> = true;
const _exactFranchiseStatus: Exact<z.infer<typeof franchiseStatusSchema>, models.FranchiseStatus> = true;
const _exactFranchise: Exact<z.infer<typeof franchiseSchema>, models.Franchise> = true;
const _exactFranchiseList: Exact<z.infer<typeof franchiseListSchema>, models.FranchiseList> = true;
const _exactFranchiseInput: Exact<z.infer<typeof franchiseInputSchema>, models.FranchiseInput> = true;
const _exactFranchiseFacets: Exact<z.infer<typeof franchiseFacetsSchema>, models.FranchiseFacets> = true;
const _exactLandingBanner: Exact<z.infer<typeof landingBannerSchema>, models.LandingBanner> = true;
const _exactLandingBannerList: Exact<z.infer<typeof landingBannerListSchema>, models.LandingBannerList> = true;
const _exactLandingBannerInput: Exact<z.infer<typeof landingBannerInputSchema>, models.LandingBannerInput> = true;
const _exactLandingSectionKey: Exact<z.infer<typeof landingSectionKeySchema>, models.LandingSectionKey> = true;
const _exactLandingSection: Exact<z.infer<typeof landingSectionSchema>, models.LandingSection> = true;
const _exactLandingSectionList: Exact<z.infer<typeof landingSectionListSchema>, models.LandingSectionList> = true;
const _exactLandingSectionInput: Exact<z.infer<typeof landingSectionInputSchema>, models.LandingSectionInput> = true;
const _exactLandingContent: Exact<z.infer<typeof landingContentSchema>, models.LandingContent> = true;
const _exactPresenceHeartbeatEvent: Exact<z.infer<typeof presenceHeartbeatEventSchema>, models.PresenceHeartbeatEvent> = true;
const _exactConsultationWatchEvent: Exact<z.infer<typeof consultationWatchEventSchema>, models.ConsultationWatchEvent> = true;
const _exactConsultationIdEvent: Exact<z.infer<typeof consultationIdEventSchema>, models.ConsultationIdEvent> = true;
const _exactConsultationRingEvent: Exact<z.infer<typeof consultationRingEventSchema>, models.ConsultationRingEvent> = true;
const _exactConsultationAcceptedEvent: Exact<z.infer<typeof consultationAcceptedEventSchema>, models.ConsultationAcceptedEvent> = true;
const _exactConsultationRejectedEvent: Exact<z.infer<typeof consultationRejectedEventSchema>, models.ConsultationRejectedEvent> = true;
const _exactConsultationCancelledEvent: Exact<z.infer<typeof consultationCancelledEventSchema>, models.ConsultationCancelledEvent> = true;
const _exactConsultationParticipantEvent: Exact<z.infer<typeof consultationParticipantEventSchema>, models.ConsultationParticipantEvent> = true;
const _exactPresenceUpdateEvent: Exact<z.infer<typeof presenceUpdateEventSchema>, models.PresenceUpdateEvent> = true;
const _exactOrderStatusEvent: Exact<z.infer<typeof orderStatusEventSchema>, models.OrderStatusEvent> = true;
const _exactNotificationEvent: Exact<z.infer<typeof notificationEventSchema>, models.NotificationEvent> = true;

export type { models };
