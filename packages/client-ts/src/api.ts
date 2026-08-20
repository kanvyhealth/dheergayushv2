/* eslint-disable */
/**
 * GENERATED FILE — DO NOT EDIT.
 *
 * Produced by `pnpm generate:clients` from packages/contracts/openapi.yaml.
 * Edit the spec and regenerate. CI regenerates and fails if this file changes,
 * which is what stops the web app and the Flutter app drifting apart (spec 6.2).
 */
import type {
  Acknowledgement,
  Address,
  AddressInput,
  AddressList,
  AdherenceSummary,
  AdminCreateDoctorRequest,
  AdminDashboard,
  AdminDoctorDetail,
  AdminNoteRequest,
  AdminUpdateDoctorRequest,
  AnalyticsMetric,
  AnalyticsReport,
  AuditLogList,
  CancelConsultationRequest,
  CancelOrderRequest,
  Cart,
  CartItemInput,
  CartItemQuantityInput,
  CheckoutOrderRequest,
  CheckoutOrderResponse,
  CheckoutQuote,
  CheckoutQuoteRequest,
  Consultation,
  ConsultationList,
  ConsultationNotes,
  ConsultationNotesInput,
  ConsultationStatus,
  CountResponse,
  CreateConsultationRequest,
  CreateMedicineReminderRequest,
  CreatePaymentOrderRequest,
  CreatePayoutRequest,
  CreatePrescriptionRequest,
  CreateRefundRequest,
  CreateReviewRequest,
  CreateSessionRequest,
  CurrentUser,
  DataExport,
  DeletionActionInput,
  DeletionRequest,
  DeletionRequestEnvelope,
  DeletionRequestInput,
  DeletionRequestList,
  DeletionRequestStatus,
  DeviceTokenInput,
  DiagnosisHistoryList,
  DoctorAvailability,
  DoctorAvailabilityInput,
  DoctorDashboard,
  DoctorList,
  DoctorPatientList,
  DoctorPayout,
  DoctorPayoutList,
  DoctorPresence,
  DoctorProfile,
  DoctorProfileChange,
  DoctorProfileChangeFields,
  DoctorProfileChangeList,
  DoctorProfileChangeStatus,
  DoctorSort,
  DoseLog,
  DoseLogList,
  DoseStatus,
  EarningsReport,
  EligibilityRequest,
  EligibilityResponse,
  FacetList,
  FollowUpPlanList,
  Franchise,
  FranchiseFacets,
  FranchiseInput,
  FranchiseList,
  FranchiseStatus,
  HealthReport,
  JoinResponse,
  LandingBanner,
  LandingBannerInput,
  LandingBannerList,
  LandingContent,
  LandingSection,
  LandingSectionInput,
  LandingSectionKey,
  LandingSectionList,
  LogDoseRequest,
  LoginRequest,
  LogoutRequest,
  MarkReadRequest,
  MedicalReport,
  MedicalReportList,
  MedicineReminder,
  MedicineReminderInput,
  MedicineReminderList,
  ModerateReviewRequest,
  NotificationList,
  NotificationPreferenceInput,
  NotificationPreferences,
  ObjectId,
  Order,
  OrderList,
  OrderStatus,
  PatientContext,
  PaymentOrderResponse,
  PayoutDetailsFull,
  PayoutDetailsInput,
  PayoutDetailsSummary,
  PayoutStatus,
  PayoutSummary,
  Prescription,
  PrescriptionList,
  PresenceUpdateRequest,
  Product,
  ProductCategory,
  ProductInput,
  ProductList,
  ProductSort,
  PublicDoctorDetail,
  PublicSettings,
  PurchasablePrescription,
  RazorpayWebhookEvent,
  RefreshRequest,
  Refund,
  RegisterDoctorRequest,
  RegisterDoctorResponse,
  RegisterReportRequest,
  RegisterRequest,
  RejectConsultationRequest,
  ReminderStatus,
  ReportFailureRequest,
  Review,
  ReviewList,
  ReviewProfileChangeRequest,
  ReviewStatus,
  SessionResponse,
  Settings,
  SettingsInput,
  SignApplicationUploadRequest,
  SignUploadRequest,
  SignedUpload,
  SignedUrl,
  SimulateSandboxPaymentCaptureRequest,
  StartOtpRequest,
  StartOtpResponse,
  StockAdjustmentRequest,
  UpdateDoctorProfileRequest,
  UpdateOrderStatusRequest,
  UpdatePayoutRequest,
  UpdateProfileRequest,
  UploadPrescriptionRequest,
  User,
  VerificationStatus,
  VerifyPaymentRequest,
  VerifyPaymentResponse,
} from '@dheergayush/contracts';
import { type ClientOptions, type RequestOptions, performRequest } from './http';

/** Parameters for `POST /auth/session`. */
export interface CreateSessionParams {
  body: CreateSessionRequest;
}

/** Parameters for `POST /auth/login`. */
export interface LoginWithPasswordParams {
  body: LoginRequest;
}

/** Parameters for `POST /auth/register`. */
export interface RegisterWithPasswordParams {
  body: RegisterRequest;
}

/** Parameters for `POST /auth/register-doctor`. */
export interface RegisterDoctorParams {
  body: RegisterDoctorRequest;
}

/** Parameters for `POST /auth/otp/start`. */
export interface StartOtpParams {
  body: StartOtpRequest;
}

/** Parameters for `POST /auth/refresh`. */
export interface RefreshSessionParams {
  body: RefreshRequest;
}

/** Parameters for `POST /auth/logout`. */
export interface LogoutParams {
  body?: LogoutRequest;
}

/** Parameters for `GET /public/doctors`. */
export interface ListPublicDoctorsParams {
  page?: number;
  limit?: number;
  specialisation?: string;
  language?: string;
  city?: string;
  state?: string;
  /** Paise, inclusive */
  minFee?: number;
  /** Paise, inclusive */
  maxFee?: number;
  availableNow?: boolean;
  sort?: DoctorSort;
}

/** Parameters for `GET /public/doctors/{doctorId}`. */
export interface GetPublicDoctorParams {
  doctorId: ObjectId;
}

/** Parameters for `GET /public/products`. */
export interface ListPublicProductsParams {
  page?: number;
  limit?: number;
  category?: ProductCategory;
  subcategory?: string;
  brand?: string;
  /** Full-text search over name, brand, indications and ingredients */
  q?: string;
  /** Paise, inclusive */
  minPrice?: number;
  /** Paise, inclusive */
  maxPrice?: number;
  sort?: ProductSort;
}

/** Parameters for `GET /public/products/{slug}`. */
export interface GetPublicProductParams {
  slug: string;
}

/** Parameters for `PATCH /me/profile`. */
export interface UpdateMyProfileParams {
  body: UpdateProfileRequest;
}

/** Parameters for `POST /me/addresses`. */
export interface CreateMyAddressParams {
  body: AddressInput;
}

/** Parameters for `PATCH /me/addresses/{addressId}`. */
export interface UpdateMyAddressParams {
  addressId: ObjectId;
  body: AddressInput;
}

/** Parameters for `DELETE /me/addresses/{addressId}`. */
export interface DeleteMyAddressParams {
  addressId: ObjectId;
}

/** Parameters for `GET /me/consultations`. */
export interface ListMyConsultationsParams {
  page?: number;
  limit?: number;
  status?: ConsultationStatus;
}

/** Parameters for `GET /me/prescriptions`. */
export interface ListMyPrescriptionsParams {
  page?: number;
  limit?: number;
}

/** Parameters for `GET /me/orders`. */
export interface ListMyOrdersParams {
  page?: number;
  limit?: number;
  status?: OrderStatus;
}

/** Parameters for `GET /me/reports`. */
export interface ListMyReportsParams {
  page?: number;
  limit?: number;
}

/** Parameters for `POST /me/reports`. */
export interface RegisterReportParams {
  body: RegisterReportRequest;
}

/** Parameters for `GET /me/notifications`. */
export interface ListMyNotificationsParams {
  page?: number;
  limit?: number;
}

/** Parameters for `POST /me/notifications/read`. */
export interface MarkNotificationsReadParams {
  body?: MarkReadRequest;
}

/** Parameters for `PUT /me/notification-preferences`. */
export interface SetNotificationPreferenceParams {
  body: NotificationPreferenceInput;
}

/** Parameters for `POST /me/device-tokens`. */
export interface RegisterDeviceTokenParams {
  body: DeviceTokenInput;
}

/** Parameters for `GET /me/medicine-reminders`. */
export interface ListMyMedicineRemindersParams {
  page?: number;
  limit?: number;
  status?: ReminderStatus;
}

/** Parameters for `POST /me/medicine-reminders`. */
export interface CreateMedicineReminderParams {
  body: CreateMedicineReminderRequest;
}

/** Parameters for `GET /me/medicine-reminders/{reminderId}`. */
export interface GetMedicineReminderParams {
  reminderId: ObjectId;
}

/** Parameters for `PATCH /me/medicine-reminders/{reminderId}`. */
export interface UpdateMedicineReminderParams {
  reminderId: ObjectId;
  body: MedicineReminderInput;
}

/** Parameters for `POST /me/medicine-reminders/{reminderId}/pause`. */
export interface PauseMedicineReminderParams {
  reminderId: ObjectId;
}

/** Parameters for `POST /me/medicine-reminders/{reminderId}/resume`. */
export interface ResumeMedicineReminderParams {
  reminderId: ObjectId;
}

/** Parameters for `POST /me/medicine-reminders/{reminderId}/stop`. */
export interface StopMedicineReminderParams {
  reminderId: ObjectId;
}

/** Parameters for `GET /me/doses`. */
export interface ListMyDosesParams {
  page?: number;
  limit?: number;
  from?: string;
  to?: string;
  status?: DoseStatus;
  reminderId?: ObjectId;
}

/** Parameters for `POST /me/doses/{doseId}/log`. */
export interface LogDoseParams {
  doseId: ObjectId;
  body: LogDoseRequest;
}

/** Parameters for `GET /me/adherence`. */
export interface GetMyAdherenceParams {
  from?: string;
  to?: string;
  reminderId?: ObjectId;
}

/** Parameters for `POST /me/deletion-request`. */
export interface RequestMyDeletionParams {
  body: DeletionRequestInput;
}

/** Parameters for `GET /admin/deletion-requests`. */
export interface ListDeletionRequestsParams {
  page?: number;
  limit?: number;
  status?: DeletionRequestStatus;
}

/** Parameters for `POST /admin/deletion-requests/{requestId}/action`. */
export interface ActionDeletionRequestParams {
  requestId: ObjectId;
  body: DeletionActionInput;
}

/** Parameters for `POST /uploads/sign`. */
export interface SignUploadParams {
  body: SignUploadRequest;
}

/** Parameters for `POST /uploads/sign-application`. */
export interface SignApplicationUploadParams {
  body: SignApplicationUploadRequest;
}

/** Parameters for `POST /consultations/eligibility`. */
export interface CheckConsultationEligibilityParams {
  body: EligibilityRequest;
}

/** Parameters for `POST /consultations`. */
export interface CreateConsultationParams {
  body: CreateConsultationRequest;
}

/** Parameters for `GET /consultations/{consultationId}`. */
export interface GetConsultationParams {
  consultationId: ObjectId;
}

/** Parameters for `POST /consultations/{consultationId}/ring`. */
export interface RingConsultationParams {
  consultationId: ObjectId;
}

/** Parameters for `POST /consultations/{consultationId}/accept`. */
export interface AcceptConsultationParams {
  consultationId: ObjectId;
}

/** Parameters for `POST /consultations/{consultationId}/reject`. */
export interface RejectConsultationParams {
  consultationId: ObjectId;
  body?: RejectConsultationRequest;
}

/** Parameters for `POST /consultations/{consultationId}/cancel`. */
export interface CancelConsultationParams {
  consultationId: ObjectId;
  body?: CancelConsultationRequest;
}

/** Parameters for `POST /consultations/{consultationId}/join`. */
export interface JoinConsultationParams {
  consultationId: ObjectId;
}

/** Parameters for `POST /consultations/{consultationId}/heartbeat`. */
export interface HeartbeatConsultationParams {
  consultationId: ObjectId;
}

/** Parameters for `POST /consultations/{consultationId}/leave`. */
export interface LeaveConsultationParams {
  consultationId: ObjectId;
}

/** Parameters for `POST /consultations/{consultationId}/complete`. */
export interface CompleteConsultationParams {
  consultationId: ObjectId;
}

/** Parameters for `POST /consultations/{consultationId}/report-failure`. */
export interface ReportConsultationFailureParams {
  consultationId: ObjectId;
  body: ReportFailureRequest;
}

/** Parameters for `POST /consultations/{consultationId}/review`. */
export interface CreateReviewParams {
  consultationId: ObjectId;
  body: CreateReviewRequest;
}

/** Parameters for `GET /consultations/{consultationId}/patient-context`. */
export interface GetConsultationPatientContextParams {
  consultationId: ObjectId;
}

/** Parameters for `GET /consultations/{consultationId}/notes`. */
export interface GetConsultationNotesParams {
  consultationId: ObjectId;
}

/** Parameters for `PUT /consultations/{consultationId}/notes`. */
export interface SaveConsultationNotesParams {
  consultationId: ObjectId;
  body: ConsultationNotesInput;
}

/** Parameters for `GET /consultations/{consultationId}/reports`. */
export interface ListConsultationReportsParams {
  consultationId: ObjectId;
}

/** Parameters for `GET /reports/{reportId}`. */
export interface GetReportParams {
  reportId: ObjectId;
}

/** Parameters for `GET /patients/{patientId}/diagnosis-history`. */
export interface GetPatientDiagnosisHistoryParams {
  patientId: ObjectId;
}

/** Parameters for `GET /consultations/{consultationId}/prescriptions`. */
export interface ListConsultationPrescriptionsParams {
  consultationId: ObjectId;
}

/** Parameters for `POST /consultations/{consultationId}/prescriptions`. */
export interface CreatePrescriptionParams {
  consultationId: ObjectId;
  body: CreatePrescriptionRequest;
}

/** Parameters for `POST /consultations/{consultationId}/prescriptions/upload`. */
export interface UploadPrescriptionParams {
  consultationId: ObjectId;
  body: UploadPrescriptionRequest;
}

/** Parameters for `GET /prescriptions/{prescriptionId}`. */
export interface GetPrescriptionParams {
  prescriptionId: ObjectId;
}

/** Parameters for `GET /prescriptions/{prescriptionId}/pdf`. */
export interface GetPrescriptionPdfParams {
  prescriptionId: ObjectId;
}

/** Parameters for `GET /prescriptions/{prescriptionId}/purchasable`. */
export interface GetPurchasablePrescriptionParams {
  prescriptionId: ObjectId;
}

/** Parameters for `POST /prescriptions/{prescriptionId}/to-cart`. */
export interface PushPrescriptionToCartParams {
  prescriptionId: ObjectId;
}

/** Parameters for `PATCH /doctors/me/profile`. */
export interface UpdateMyDoctorProfileParams {
  body: UpdateDoctorProfileRequest;
}

/** Parameters for `PUT /doctors/me/availability`. */
export interface SaveMyAvailabilityParams {
  body: DoctorAvailabilityInput;
}

/** Parameters for `PUT /doctors/me/presence`. */
export interface SetMyPresenceParams {
  body: PresenceUpdateRequest;
}

/** Parameters for `GET /doctors/me/consultations`. */
export interface ListMyDoctorConsultationsParams {
  page?: number;
  limit?: number;
  status?: ConsultationStatus;
  from?: string;
  to?: string;
}

/** Parameters for `GET /doctors/me/earnings`. */
export interface GetMyEarningsParams {
  from?: string;
  to?: string;
}

/** Parameters for `PUT /doctors/me/payout-details`. */
export interface SetMyPayoutDetailsParams {
  body: PayoutDetailsInput;
}

/** Parameters for `GET /doctors/me/profile-changes`. */
export interface ListMyProfileChangesParams {
  page?: number;
  limit?: number;
}

/** Parameters for `POST /doctors/me/profile-changes`. */
export interface SubmitProfileChangeParams {
  body: DoctorProfileChangeFields;
}

/** Parameters for `GET /doctors/me/patients`. */
export interface ListMyPatientsParams {
  page?: number;
  limit?: number;
  q?: string;
}

/** Parameters for `GET /doctors/me/patients/{patientId}`. */
export interface GetMyPatientContextParams {
  patientId: ObjectId;
}

/** Parameters for `GET /doctors/me/payouts`. */
export interface ListMyPayoutsParams {
  page?: number;
  limit?: number;
}

/** Parameters for `GET /doctors/{doctorId}/reviews`. */
export interface ListDoctorReviewsParams {
  doctorId: ObjectId;
  page?: number;
  limit?: number;
}

/** Parameters for `POST /cart/items`. */
export interface AddCartItemParams {
  body: CartItemInput;
}

/** Parameters for `PATCH /cart/items/{productId}`. */
export interface UpdateCartItemParams {
  productId: ObjectId;
  body: CartItemQuantityInput;
}

/** Parameters for `DELETE /cart/items/{productId}`. */
export interface RemoveCartItemParams {
  productId: ObjectId;
}

/** Parameters for `POST /checkout/quote`. */
export interface QuoteCheckoutParams {
  body: CheckoutQuoteRequest;
}

/** Parameters for `POST /checkout/order`. */
export interface CreateCheckoutOrderParams {
  body: CheckoutOrderRequest;
}

/** Parameters for `GET /orders/{orderId}`. */
export interface GetOrderParams {
  orderId: ObjectId;
}

/** Parameters for `POST /orders/{orderId}/cancel`. */
export interface CancelOrderParams {
  orderId: ObjectId;
  body?: CancelOrderRequest;
}

/** Parameters for `GET /orders/{orderId}/invoice`. */
export interface GetOrderInvoiceParams {
  orderId: ObjectId;
}

/** Parameters for `POST /payments/order`. */
export interface CreatePaymentOrderParams {
  body: CreatePaymentOrderRequest;
}

/** Parameters for `POST /payments/sandbox/capture`. */
export interface SimulateSandboxPaymentCaptureParams {
  body: SimulateSandboxPaymentCaptureRequest;
}

/** Parameters for `POST /payments/verify`. */
export interface VerifyPaymentParams {
  body: VerifyPaymentRequest;
}

/** Parameters for `POST /webhooks/razorpay`. */
export interface HandleRazorpayWebhookParams {
  xRazorpaySignature: string;
  body: RazorpayWebhookEvent;
}

/** Parameters for `GET /admin/doctors`. */
export interface AdminListDoctorsParams {
  page?: number;
  limit?: number;
  verificationStatus?: VerificationStatus;
  q?: string;
}

/** Parameters for `POST /admin/doctors`. */
export interface AdminCreateDoctorParams {
  body: AdminCreateDoctorRequest;
}

/** Parameters for `GET /admin/doctors/{doctorId}`. */
export interface AdminGetDoctorParams {
  doctorId: ObjectId;
}

/** Parameters for `PATCH /admin/doctors/{doctorId}`. */
export interface AdminUpdateDoctorParams {
  doctorId: ObjectId;
  body: AdminUpdateDoctorRequest;
}

/** Parameters for `GET /admin/doctors/{doctorId}/payout-details`. */
export interface AdminGetDoctorPayoutDetailsParams {
  doctorId: ObjectId;
}

/** Parameters for `GET /admin/profile-changes`. */
export interface AdminListProfileChangesParams {
  page?: number;
  limit?: number;
  status?: DoctorProfileChangeStatus;
}

/** Parameters for `POST /admin/profile-changes/{changeId}/approve`. */
export interface AdminApproveProfileChangeParams {
  changeId: ObjectId;
  body?: ReviewProfileChangeRequest;
}

/** Parameters for `POST /admin/profile-changes/{changeId}/reject`. */
export interface AdminRejectProfileChangeParams {
  changeId: ObjectId;
  body?: ReviewProfileChangeRequest;
}

/** Parameters for `GET /admin/franchises`. */
export interface AdminListFranchisesParams {
  page?: number;
  limit?: number;
  q?: string;
  state?: string;
  district?: string;
  status?: FranchiseStatus;
}

/** Parameters for `POST /admin/franchises`. */
export interface AdminCreateFranchiseParams {
  body: FranchiseInput;
}

/** Parameters for `GET /admin/franchises/{franchiseId}`. */
export interface AdminGetFranchiseParams {
  franchiseId: ObjectId;
}

/** Parameters for `PATCH /admin/franchises/{franchiseId}`. */
export interface AdminUpdateFranchiseParams {
  franchiseId: ObjectId;
  body: FranchiseInput;
}

/** Parameters for `GET /admin/banners`. */
export interface AdminListBannersParams {
  page?: number;
  limit?: number;
}

/** Parameters for `POST /admin/banners`. */
export interface AdminCreateBannerParams {
  body: LandingBannerInput;
}

/** Parameters for `PATCH /admin/banners/{bannerId}`. */
export interface AdminUpdateBannerParams {
  bannerId: ObjectId;
  body: LandingBannerInput;
}

/** Parameters for `DELETE /admin/banners/{bannerId}`. */
export interface AdminDeleteBannerParams {
  bannerId: ObjectId;
}

/** Parameters for `PUT /admin/landing-sections/{sectionKey}`. */
export interface AdminUpdateLandingSectionParams {
  sectionKey: LandingSectionKey;
  body: LandingSectionInput;
}

/** Parameters for `GET /admin/consultations`. */
export interface AdminListConsultationsParams {
  page?: number;
  limit?: number;
  status?: ConsultationStatus;
  /** Only consultations that have been in a transient state too long */
  stuck?: boolean;
}

/** Parameters for `POST /admin/consultations/{consultationId}/force-end`. */
export interface AdminForceEndConsultationParams {
  consultationId: ObjectId;
  body?: AdminNoteRequest;
}

/** Parameters for `GET /admin/products`. */
export interface AdminListProductsParams {
  page?: number;
  limit?: number;
  q?: string;
  lowStock?: boolean;
}

/** Parameters for `POST /admin/products`. */
export interface AdminCreateProductParams {
  body: ProductInput;
}

/** Parameters for `PATCH /admin/products/{productId}`. */
export interface AdminUpdateProductParams {
  productId: ObjectId;
  body: ProductInput;
}

/** Parameters for `DELETE /admin/products/{productId}`. */
export interface AdminDeleteProductParams {
  productId: ObjectId;
}

/** Parameters for `POST /admin/products/{productId}/stock`. */
export interface AdminAdjustStockParams {
  productId: ObjectId;
  body: StockAdjustmentRequest;
}

/** Parameters for `GET /admin/orders`. */
export interface AdminListOrdersParams {
  page?: number;
  limit?: number;
  status?: OrderStatus;
}

/** Parameters for `PATCH /admin/orders/{orderId}/status`. */
export interface AdminUpdateOrderStatusParams {
  orderId: ObjectId;
  body: UpdateOrderStatusRequest;
}

/** Parameters for `POST /admin/orders/{orderId}/dispatch`. */
export interface AdminDispatchOrderParams {
  orderId: ObjectId;
}

/** Parameters for `GET /admin/payouts/summary`. */
export interface AdminPayoutSummaryParams {
  from?: string;
  to?: string;
}

/** Parameters for `GET /admin/payouts`. */
export interface AdminListPayoutsParams {
  page?: number;
  limit?: number;
  doctorId?: ObjectId;
  status?: PayoutStatus;
}

/** Parameters for `POST /admin/payouts`. */
export interface AdminCreatePayoutParams {
  body: CreatePayoutRequest;
}

/** Parameters for `PATCH /admin/payouts/{payoutId}`. */
export interface AdminUpdatePayoutParams {
  payoutId: ObjectId;
  body: UpdatePayoutRequest;
}

/** Parameters for `POST /admin/refunds`. */
export interface AdminCreateRefundParams {
  body: CreateRefundRequest;
}

/** Parameters for `GET /admin/reviews`. */
export interface AdminListReviewsParams {
  page?: number;
  limit?: number;
  status?: ReviewStatus;
}

/** Parameters for `PATCH /admin/reviews/{reviewId}`. */
export interface AdminModerateReviewParams {
  reviewId: ObjectId;
  body: ModerateReviewRequest;
}

/** Parameters for `GET /admin/analytics/{metric}`. */
export interface GetAdminAnalyticsParams {
  metric: AnalyticsMetric;
  from?: string;
  to?: string;
}

/** Parameters for `GET /admin/audit-logs`. */
export interface AdminListAuditLogsParams {
  page?: number;
  limit?: number;
  action?: string;
  entityType?: string;
  actorId?: ObjectId;
}

/** Parameters for `PUT /admin/settings`. */
export interface UpdateAdminSettingsParams {
  body: SettingsInput;
}

/**
 * The only way either app talks to the API. Hand-written `fetch` calls against
 * these routes are not permitted (CLAUDE.md rule 7) — add the endpoint to
 * `openapi.yaml` and regenerate instead.
 */
export class DheergayushClient {
  constructor(private readonly options: ClientOptions) {}

  /**
   * GET /health
   *
   * Liveness and dependency report
   *
   * Both dependency probes are real round trips. Answers 200 when healthy and
   * 503 when degraded, with the same body either way — a status page needs the
   * detail in both cases.
   *
   *
   * No authentication required.
   */
  getHealth(options?: RequestOptions): Promise<HealthReport> {
    return performRequest<HealthReport>(this.options, {
      method: 'get',
      path: '/health',
      options,
    });
  }

  /**
   * POST /auth/session
   *
   * Exchange a Firebase ID token for our own JWT pair
   *
   * Verifies the token with Firebase, upserts the user, and issues our tokens.
   * Firebase never touches the database (spec Section 3). Doctor and admin
   * sessions additionally require `verification.status === 'verified'`.
   *
   *
   * No authentication required.
   */
  createSession(params: CreateSessionParams, options?: RequestOptions): Promise<SessionResponse> {
    return performRequest<SessionResponse>(this.options, {
      method: 'post',
      path: '/auth/session',
      body: params.body,
      options,
    });
  }

  /**
   * POST /auth/login
   *
   * Sign in with email and password
   *
   * For returning users who set a password at registration. Returns the same
   * `SessionResponse` as `/auth/session`. Answers `401 UNAUTHORIZED` with a
   * generic message when the email or password is wrong.
   *
   *
   * No authentication required.
   */
  loginWithPassword(params: LoginWithPasswordParams, options?: RequestOptions): Promise<SessionResponse> {
    return performRequest<SessionResponse>(this.options, {
      method: 'post',
      path: '/auth/login',
      body: params.body,
      options,
    });
  }

  /**
   * POST /auth/register
   *
   * Create an account with email and password
   *
   * Registration path until Firebase phone OTP is wired on the client. Requires
   * DPDP consent. A mobile number can be added later from the profile. Answers
   * `409 CONFLICT` when the email is already registered.
   *
   *
   * No authentication required.
   */
  registerWithPassword(params: RegisterWithPasswordParams, options?: RequestOptions): Promise<SessionResponse> {
    return performRequest<SessionResponse>(this.options, {
      method: 'post',
      path: '/auth/register',
      body: params.body,
      options,
    });
  }

  /**
   * POST /auth/register-doctor
   *
   * Practitioner self-registration; stays pending until an admin verifies
   *
   * Creates a doctor user and a `pending` profile. Does **not** issue a session —
   * Telemedicine Practice Guidelines require a verified AYUSH number before the
   * account can consult, so sign-in stays `403 FORBIDDEN` until an admin verifies.
   * Duplicate email, phone, or registration number answers `409 CONFLICT`.
   *
   *
   * No authentication required.
   */
  registerDoctor(params: RegisterDoctorParams, options?: RequestOptions): Promise<RegisterDoctorResponse> {
    return performRequest<RegisterDoctorResponse>(this.options, {
      method: 'post',
      path: '/auth/register-doctor',
      body: params.body,
      options,
    });
  }

  /**
   * POST /auth/otp/start
   *
   * Rate-limit gate, called before asking Firebase for an OTP
   *
   * Firebase sends the SMS, not us, so the only place a per-phone limit can live is
   * in front of the request. The client calls this first and only proceeds to
   * Firebase when it answers 200.
   *
   * Answers `429 RATE_LIMITED` with `retryAfterSeconds` once the window is spent.
   * Treat a client that skips this call as hostile — `/auth/session` counts failed
   * exchanges against the same window.
   *
   *
   * No authentication required.
   */
  startOtp(params: StartOtpParams, options?: RequestOptions): Promise<StartOtpResponse> {
    return performRequest<StartOtpResponse>(this.options, {
      method: 'post',
      path: '/auth/otp/start',
      body: params.body,
      options,
    });
  }

  /**
   * POST /auth/refresh
   *
   * Rotate a refresh token for a new pair
   *
   * No authentication required.
   */
  refreshSession(params: RefreshSessionParams, options?: RequestOptions): Promise<SessionResponse> {
    return performRequest<SessionResponse>(this.options, {
      method: 'post',
      path: '/auth/refresh',
      body: params.body,
      options,
    });
  }

  /**
   * POST /auth/logout
   *
   * Revoke the refresh token and clear the device token
   */
  logout(params: LogoutParams, options?: RequestOptions): Promise<Acknowledgement> {
    return performRequest<Acknowledgement>(this.options, {
      method: 'post',
      path: '/auth/logout',
      body: params.body,
      options,
    });
  }

  /**
   * GET /auth/me
   *
   * Current user plus the role-specific profile
   */
  getCurrentUser(options?: RequestOptions): Promise<CurrentUser> {
    return performRequest<CurrentUser>(this.options, {
      method: 'get',
      path: '/auth/me',
      options,
    });
  }

  /**
   * GET /public/doctors
   *
   * Doctor search
   *
   * Server-rendered by Next.js. Returns the effective presence status, which is
   * computed per request and never stored (docs/data-model.md).
   *
   *
   * No authentication required.
   */
  listPublicDoctors(params: ListPublicDoctorsParams, options?: RequestOptions): Promise<DoctorList> {
    return performRequest<DoctorList>(this.options, {
      method: 'get',
      path: '/public/doctors',
      query: {
        page: params.page,
        limit: params.limit,
        specialisation: params.specialisation,
        language: params.language,
        city: params.city,
        state: params.state,
        minFee: params.minFee,
        maxFee: params.maxFee,
        availableNow: params.availableNow,
        sort: params.sort,
      },
      options,
    });
  }

  /**
   * GET /public/doctors/{doctorId}
   *
   * Public doctor profile
   *
   * The AYUSH registration number is part of this payload and must be visible to
   * the patient before the call (Telemedicine Practice Guidelines 2020).
   *
   *
   * No authentication required.
   */
  getPublicDoctor(params: GetPublicDoctorParams, options?: RequestOptions): Promise<PublicDoctorDetail> {
    return performRequest<PublicDoctorDetail>(this.options, {
      method: 'get',
      path: `/public/doctors/${encodeURIComponent(String(params.doctorId))}`,
      options,
    });
  }

  /**
   * GET /public/products
   *
   * Catalogue listing
   *
   * No authentication required.
   */
  listPublicProducts(params: ListPublicProductsParams, options?: RequestOptions): Promise<ProductList> {
    return performRequest<ProductList>(this.options, {
      method: 'get',
      path: '/public/products',
      query: {
        page: params.page,
        limit: params.limit,
        category: params.category,
        subcategory: params.subcategory,
        brand: params.brand,
        q: params.q,
        minPrice: params.minPrice,
        maxPrice: params.maxPrice,
        sort: params.sort,
      },
      options,
    });
  }

  /**
   * GET /public/products/{slug}
   *
   * Product detail page
   *
   * No authentication required.
   */
  getPublicProduct(params: GetPublicProductParams, options?: RequestOptions): Promise<Product> {
    return performRequest<Product>(this.options, {
      method: 'get',
      path: `/public/products/${encodeURIComponent(String(params.slug))}`,
      options,
    });
  }

  /**
   * GET /public/brands
   *
   * Brand facets for the filter UI
   *
   * No authentication required.
   */
  listBrands(options?: RequestOptions): Promise<FacetList> {
    return performRequest<FacetList>(this.options, {
      method: 'get',
      path: '/public/brands',
      options,
    });
  }

  /**
   * GET /public/categories
   *
   * Category facets for the filter UI
   *
   * No authentication required.
   */
  listCategories(options?: RequestOptions): Promise<FacetList> {
    return performRequest<FacetList>(this.options, {
      method: 'get',
      path: '/public/categories',
      options,
    });
  }

  /**
   * GET /public/landing-content
   *
   * Admin-configured landing sections and live banners
   *
   * The banners returned are the ones live **right now** — active, started, and not
   * expired — evaluated in the query rather than against a stored flag, so an
   * expired sale cannot linger between sweeps. Ordered by priority.
   *
   * Sections carry only what an admin has overridden; a null field means the page
   * should use its built-in copy from the message files.
   *
   *
   * No authentication required.
   */
  getLandingContent(options?: RequestOptions): Promise<LandingContent> {
    return performRequest<LandingContent>(this.options, {
      method: 'get',
      path: '/public/landing-content',
      options,
    });
  }

  /**
   * GET /public/settings
   *
   * Support contacts and delivery thresholds
   *
   * These stop being hardcoded per page the way they are in v1. Both clients read
   * them from here.
   *
   *
   * No authentication required.
   */
  getPublicSettings(options?: RequestOptions): Promise<PublicSettings> {
    return performRequest<PublicSettings>(this.options, {
      method: 'get',
      path: '/public/settings',
      options,
    });
  }

  /** GET /me/profile */
  getMyProfile(options?: RequestOptions): Promise<User> {
    return performRequest<User>(this.options, {
      method: 'get',
      path: '/me/profile',
      options,
    });
  }

  /** PATCH /me/profile */
  updateMyProfile(params: UpdateMyProfileParams, options?: RequestOptions): Promise<User> {
    return performRequest<User>(this.options, {
      method: 'patch',
      path: '/me/profile',
      body: params.body,
      options,
    });
  }

  /**
   * POST /me/profile/complete-onboarding
   *
   * Mark first-time profile setup as done without changing fields
   *
   * Called when a new user skips the optional profile step. Idempotent — a user
   * who has already completed onboarding gets their current profile back.
   */
  completeProfileOnboarding(options?: RequestOptions): Promise<User> {
    return performRequest<User>(this.options, {
      method: 'post',
      path: '/me/profile/complete-onboarding',
      options,
    });
  }

  /** GET /me/addresses */
  listMyAddresses(options?: RequestOptions): Promise<AddressList> {
    return performRequest<AddressList>(this.options, {
      method: 'get',
      path: '/me/addresses',
      options,
    });
  }

  /** POST /me/addresses */
  createMyAddress(params: CreateMyAddressParams, options?: RequestOptions): Promise<Address> {
    return performRequest<Address>(this.options, {
      method: 'post',
      path: '/me/addresses',
      body: params.body,
      options,
    });
  }

  /** PATCH /me/addresses/{addressId} */
  updateMyAddress(params: UpdateMyAddressParams, options?: RequestOptions): Promise<Address> {
    return performRequest<Address>(this.options, {
      method: 'patch',
      path: `/me/addresses/${encodeURIComponent(String(params.addressId))}`,
      body: params.body,
      options,
    });
  }

  /** DELETE /me/addresses/{addressId} */
  deleteMyAddress(params: DeleteMyAddressParams, options?: RequestOptions): Promise<Acknowledgement> {
    return performRequest<Acknowledgement>(this.options, {
      method: 'delete',
      path: `/me/addresses/${encodeURIComponent(String(params.addressId))}`,
      options,
    });
  }

  /** GET /me/consultations */
  listMyConsultations(params: ListMyConsultationsParams, options?: RequestOptions): Promise<ConsultationList> {
    return performRequest<ConsultationList>(this.options, {
      method: 'get',
      path: '/me/consultations',
      query: {
        page: params.page,
        limit: params.limit,
        status: params.status,
      },
      options,
    });
  }

  /** GET /me/prescriptions */
  listMyPrescriptions(params: ListMyPrescriptionsParams, options?: RequestOptions): Promise<PrescriptionList> {
    return performRequest<PrescriptionList>(this.options, {
      method: 'get',
      path: '/me/prescriptions',
      query: {
        page: params.page,
        limit: params.limit,
      },
      options,
    });
  }

  /** GET /me/orders */
  listMyOrders(params: ListMyOrdersParams, options?: RequestOptions): Promise<OrderList> {
    return performRequest<OrderList>(this.options, {
      method: 'get',
      path: '/me/orders',
      query: {
        page: params.page,
        limit: params.limit,
        status: params.status,
      },
      options,
    });
  }

  /** GET /me/reports */
  listMyReports(params: ListMyReportsParams, options?: RequestOptions): Promise<MedicalReportList> {
    return performRequest<MedicalReportList>(this.options, {
      method: 'get',
      path: '/me/reports',
      query: {
        page: params.page,
        limit: params.limit,
      },
      options,
    });
  }

  /**
   * POST /me/reports
   *
   * Record a report whose bytes have already been uploaded
   *
   * The second half of the upload. `POST /uploads/sign` returns an `objectKey` and
   * a URL to PUT the bytes to; this turns that object into a record.
   *
   * The server **reads the stored object back and sniffs its real type from its own
   * first bytes** rather than trusting the file name or the content type the
   * uploader declared — both are chosen by the client, and the signed PUT only
   * pinned what was claimed. It also re-reads the size from storage.
   *
   * At most 5 reports may be attached to one consultation.
   */
  registerReport(params: RegisterReportParams, options?: RequestOptions): Promise<MedicalReport> {
    return performRequest<MedicalReport>(this.options, {
      method: 'post',
      path: '/me/reports',
      body: params.body,
      options,
    });
  }

  /**
   * GET /me/follow-up-plans
   *
   * Active plans, remaining free calls and expiry
   */
  listMyFollowUpPlans(options?: RequestOptions): Promise<FollowUpPlanList> {
    return performRequest<FollowUpPlanList>(this.options, {
      method: 'get',
      path: '/me/follow-up-plans',
      options,
    });
  }

  /**
   * GET /me/notifications
   *
   * The REST equivalent of the `notification:new` socket event.
   */
  listMyNotifications(params: ListMyNotificationsParams, options?: RequestOptions): Promise<NotificationList> {
    return performRequest<NotificationList>(this.options, {
      method: 'get',
      path: '/me/notifications',
      query: {
        page: params.page,
        limit: params.limit,
      },
      options,
    });
  }

  /**
   * POST /me/notifications/read
   *
   * Mark one notification read, or all of them
   *
   * Scoped to the caller, so there is no id belonging to somebody else that could
   * be marked. Omitting `notificationId` clears the whole unread badge.
   */
  markNotificationsRead(params: MarkNotificationsReadParams, options?: RequestOptions): Promise<CountResponse> {
    return performRequest<CountResponse>(this.options, {
      method: 'post',
      path: '/me/notifications/read',
      body: params.body,
      options,
    });
  }

  /**
   * GET /me/notification-preferences
   *
   * Which notification types go to which channels
   */
  getNotificationPreferences(options?: RequestOptions): Promise<NotificationPreferences> {
    return performRequest<NotificationPreferences>(this.options, {
      method: 'get',
      path: '/me/notification-preferences',
      options,
    });
  }

  /**
   * PUT /me/notification-preferences
   *
   * Choose the channels for one notification type
   *
   * **Transactional types cannot be disabled** and answer 422 — a payment, a
   * refund, a consultation ring or a delivery is not something a patient can be
   * left uninformed about. Refused rather than silently ignored: a preference that
   * appears to save and does nothing is worse than one that is refused.
   */
  setNotificationPreference(params: SetNotificationPreferenceParams, options?: RequestOptions): Promise<NotificationPreferences> {
    return performRequest<NotificationPreferences>(this.options, {
      method: 'put',
      path: '/me/notification-preferences',
      body: params.body,
      options,
    });
  }

  /**
   * POST /me/device-tokens
   *
   * Register an FCM token
   *
   * Required for backgrounded call ringing — a backgrounded Flutter app holds no
   * socket, so the ring is fanned out over FCM in parallel (spec 6.1).
   */
  registerDeviceToken(params: RegisterDeviceTokenParams, options?: RequestOptions): Promise<Acknowledgement> {
    return performRequest<Acknowledgement>(this.options, {
      method: 'post',
      path: '/me/device-tokens',
      body: params.body,
      options,
    });
  }

  /**
   * GET /me/medicine-reminders
   *
   * The caller's medicine reminders
   */
  listMyMedicineReminders(params: ListMyMedicineRemindersParams, options?: RequestOptions): Promise<MedicineReminderList> {
    return performRequest<MedicineReminderList>(this.options, {
      method: 'get',
      path: '/me/medicine-reminders',
      query: {
        page: params.page,
        limit: params.limit,
        status: params.status,
      },
      options,
    });
  }

  /**
   * POST /me/medicine-reminders
   *
   * Create a reminder
   *
   * A reminder either points at one medicine on one of the caller's prescriptions
   * (`prescriptionId` + `medicineIndex`, both or neither) or stands alone with a
   * name the patient typed.
   *
   * Creating a second reminder for a `(prescriptionId, medicineIndex)` that already
   * has one answers **200 with the existing reminder** rather than an error — the
   * right answer to a second tap is the thing that already exists. Answers 422
   * `REMINDER_LIMIT_REACHED` past 20 active reminders, with `details.limit` and
   * `details.active`.
   */
  createMedicineReminder(params: CreateMedicineReminderParams, options?: RequestOptions): Promise<MedicineReminder> {
    return performRequest<MedicineReminder>(this.options, {
      method: 'post',
      path: '/me/medicine-reminders',
      body: params.body,
      options,
    });
  }

  /**
   * GET /me/medicine-reminders/{reminderId}
   *
   * Answers 404 — never 403 — for a reminder belonging to somebody else, so an id
   * the caller may not see is indistinguishable from one that does not exist.
   */
  getMedicineReminder(params: GetMedicineReminderParams, options?: RequestOptions): Promise<MedicineReminder> {
    return performRequest<MedicineReminder>(this.options, {
      method: 'get',
      path: `/me/medicine-reminders/${encodeURIComponent(String(params.reminderId))}`,
      options,
    });
  }

  /**
   * PATCH /me/medicine-reminders/{reminderId}
   *
   * Change the schedule
   *
   * Only the schedule is patchable. `source`, `snapshot` and `prescriptionId` are
   * absent from the body schema, so what a reminder *is* cannot be rewritten into
   * something else.
   */
  updateMedicineReminder(params: UpdateMedicineReminderParams, options?: RequestOptions): Promise<MedicineReminder> {
    return performRequest<MedicineReminder>(this.options, {
      method: 'patch',
      path: `/me/medicine-reminders/${encodeURIComponent(String(params.reminderId))}`,
      body: params.body,
      options,
    });
  }

  /**
   * POST /me/medicine-reminders/{reminderId}/pause
   *
   * Stops the alerts without ending the course. Answers 409 `INVALID_TRANSITION`
   * from a terminal status, naming the allowed moves in `details.allowed`.
   */
  pauseMedicineReminder(params: PauseMedicineReminderParams, options?: RequestOptions): Promise<MedicineReminder> {
    return performRequest<MedicineReminder>(this.options, {
      method: 'post',
      path: `/me/medicine-reminders/${encodeURIComponent(String(params.reminderId))}/pause`,
      options,
    });
  }

  /**
   * POST /me/medicine-reminders/{reminderId}/resume
   *
   * Resumes from now. Doses that fell due while paused are **not** back-filled —
   * being reminded about a dose whose moment has passed is noise, not a reminder.
   */
  resumeMedicineReminder(params: ResumeMedicineReminderParams, options?: RequestOptions): Promise<MedicineReminder> {
    return performRequest<MedicineReminder>(this.options, {
      method: 'post',
      path: `/me/medicine-reminders/${encodeURIComponent(String(params.reminderId))}/resume`,
      options,
    });
  }

  /**
   * POST /me/medicine-reminders/{reminderId}/stop
   *
   * End a reminder for good
   *
   * There is deliberately no `DELETE`. Dose history is anchored to the reminder that
   * produced it, so deleting one would silently rewrite an adherence figure that has
   * already been shown. `cancelled` is terminal and honest.
   */
  stopMedicineReminder(params: StopMedicineReminderParams, options?: RequestOptions): Promise<MedicineReminder> {
    return performRequest<MedicineReminder>(this.options, {
      method: 'post',
      path: `/me/medicine-reminders/${encodeURIComponent(String(params.reminderId))}/stop`,
      options,
    });
  }

  /**
   * GET /me/doses
   *
   * Doses due, taken, skipped and missed
   */
  listMyDoses(params: ListMyDosesParams, options?: RequestOptions): Promise<DoseLogList> {
    return performRequest<DoseLogList>(this.options, {
      method: 'get',
      path: '/me/doses',
      query: {
        page: params.page,
        limit: params.limit,
        from: params.from,
        to: params.to,
        status: params.status,
        reminderId: params.reminderId,
      },
      options,
    });
  }

  /**
   * POST /me/doses/{doseId}/log
   *
   * Record a dose as taken or skipped
   *
   * The body enum is `DoseLogAction`, which is narrower than `DoseStatus` — a client
   * can never assert `missed` or reset a dose to `pending`.
   *
   * `missed` may still be corrected to `taken` or `skipped`: somebody who took their
   * medicine and did not reach for their phone should not be scored as if they had
   * not. `taken` and `skipped` are terminal, and logging the same value twice returns
   * the row unchanged rather than answering 409 — a retried tap on a flaky connection
   * must not look like a failure.
   */
  logDose(params: LogDoseParams, options?: RequestOptions): Promise<DoseLog> {
    return performRequest<DoseLog>(this.options, {
      method: 'post',
      path: `/me/doses/${encodeURIComponent(String(params.doseId))}/log`,
      body: params.body,
      options,
    });
  }

  /**
   * GET /me/adherence
   *
   * How much of the course was actually taken
   *
   * Computed on read from the dose log, never stored — dose rows stay correctable, so
   * a stored total would need invalidating on every write and would become a second
   * home for a derived fact.
   *
   * The window defaults to the last 30 days and is capped at 90.
   */
  getMyAdherence(params: GetMyAdherenceParams, options?: RequestOptions): Promise<AdherenceSummary> {
    return performRequest<AdherenceSummary>(this.options, {
      method: 'get',
      path: '/me/adherence',
      query: {
        from: params.from,
        to: params.to,
        reminderId: params.reminderId,
      },
      options,
    });
  }

  /**
   * GET /me/data-export
   *
   * Everything held about the caller, as one JSON document
   *
   * DPDP Act 2023, the right of access. Assembled live rather than queued, because
   * a request that arrives by email days later is one nobody trusts came from us.
   *
   * Report and prescription **files** are listed by name and date with a
   * short-lived download URL each — the bytes are not inlined, which would make
   * the response tens of megabytes and put medical images in a log-adjacent path.
   *
   * Rate limited hard: the query touches every collection the caller appears in.
   */
  exportMyData(options?: RequestOptions): Promise<DataExport> {
    return performRequest<DataExport>(this.options, {
      method: 'get',
      path: '/me/data-export',
      options,
    });
  }

  /**
   * GET /me/deletion-request
   *
   * The caller's open erasure request, if there is one
   */
  getMyDeletionRequest(options?: RequestOptions): Promise<DeletionRequestEnvelope> {
    return performRequest<DeletionRequestEnvelope>(this.options, {
      method: 'get',
      path: '/me/deletion-request',
      options,
    });
  }

  /**
   * POST /me/deletion-request
   *
   * Ask for the account to be erased
   *
   * Records the request; it does not erase immediately. **Some of this data cannot
   * lawfully be deleted on request** — the Telemedicine Practice Guidelines 2020
   * require a doctor to keep consultation and prescription records, and pharmacy
   * sale records against a prescription are retained under the Drugs and Cosmetics
   * Rules. What happens instead is described in `docs/data-retention.md` and
   * summarised in `retentionNotice` on the response: identity and contact details
   * are erased, and the clinical and transaction records that must be kept are
   * detached from them.
   *
   * Refused while a consultation is live or an order is in flight — erasing a
   * patient mid-consultation would strand the doctor.
   */
  requestMyDeletion(params: RequestMyDeletionParams, options?: RequestOptions): Promise<DeletionRequest> {
    return performRequest<DeletionRequest>(this.options, {
      method: 'post',
      path: '/me/deletion-request',
      body: params.body,
      options,
    });
  }

  /**
   * DELETE /me/deletion-request
   *
   * Withdraw an erasure request before it is actioned
   */
  cancelMyDeletionRequest(options?: RequestOptions): Promise<Acknowledgement> {
    return performRequest<Acknowledgement>(this.options, {
      method: 'delete',
      path: '/me/deletion-request',
      options,
    });
  }

  /**
   * GET /admin/deletion-requests
   *
   * Erasure requests awaiting action
   */
  listDeletionRequests(params: ListDeletionRequestsParams, options?: RequestOptions): Promise<DeletionRequestList> {
    return performRequest<DeletionRequestList>(this.options, {
      method: 'get',
      path: '/admin/deletion-requests',
      query: {
        page: params.page,
        limit: params.limit,
        status: params.status,
      },
      options,
    });
  }

  /**
   * POST /admin/deletion-requests/{requestId}/action
   *
   * Carry out or refuse an erasure request
   *
   * `complete` runs the erasure in one transaction: identity and contact fields are
   * overwritten, addresses and device tokens are removed, and the clinical and
   * order records that must be retained keep their patient reference but lose the
   * person behind it. `reject` requires a reason, which the patient sees.
   *
   * Audited with before and after state like every other admin action.
   */
  actionDeletionRequest(params: ActionDeletionRequestParams, options?: RequestOptions): Promise<DeletionRequest> {
    return performRequest<DeletionRequest>(this.options, {
      method: 'post',
      path: `/admin/deletion-requests/${encodeURIComponent(String(params.requestId))}/action`,
      body: params.body,
      options,
    });
  }

  /**
   * POST /uploads/sign
   *
   * A short-lived signed URL for a direct browser-to-R2 upload
   *
   * Files never pass through the API. The client PUTs straight to the returned URL
   * and then sends `objectKey` back on whichever record it belongs to — a medical
   * report, a scanned prescription, a product image.
   *
   * The server, not the client, chooses `objectKey`, so a caller cannot write
   * outside its own prefix or overwrite somebody else's report. MIME type and size
   * are checked against a per-purpose allowlist before the URL is issued; a signed
   * URL for `application/pdf` will not accept an executable.
   */
  signUpload(params: SignUploadParams, options?: RequestOptions): Promise<SignedUpload> {
    return performRequest<SignedUpload>(this.options, {
      method: 'post',
      path: '/uploads/sign',
      body: params.body,
      options,
    });
  }

  /**
   * POST /uploads/sign-application
   *
   * Signed upload for a practitioner applying before they have an account
   *
   * Unauthenticated. Only `doctor_application_photo` and `doctor_application_document`
   * are accepted. Keys land under `doctor-applications/photos|documents/{guestId}/…`
   * (or the client may prefer Cloudinary folders `dheergayush/doctor-photos` and
   * `dheergayush/doctor-documents` via the web app). Rate-limited per IP.
   *
   *
   * No authentication required.
   */
  signApplicationUpload(params: SignApplicationUploadParams, options?: RequestOptions): Promise<SignedUpload> {
    return performRequest<SignedUpload>(this.options, {
      method: 'post',
      path: '/uploads/sign-application',
      body: params.body,
      options,
    });
  }

  /**
   * POST /consultations/eligibility
   *
   * Can this patient book this doctor for free?
   *
   * Call this **before** showing the payment screen.
   */
  checkConsultationEligibility(params: CheckConsultationEligibilityParams, options?: RequestOptions): Promise<EligibilityResponse> {
    return performRequest<EligibilityResponse>(this.options, {
      method: 'post',
      path: '/consultations/eligibility',
      body: params.body,
      options,
    });
  }

  /**
   * POST /consultations
   *
   * Create a consultation
   *
   * Created in `created` or `awaiting_payment`. A free follow-up decrements
   * `usedFreeCalls` inside the same transaction (spec P6) — never optimistically
   * from the client.
   */
  createConsultation(params: CreateConsultationParams, options?: RequestOptions): Promise<Consultation> {
    return performRequest<Consultation>(this.options, {
      method: 'post',
      path: '/consultations',
      body: params.body,
      options,
    });
  }

  /**
   * GET /consultations/{consultationId}
   *
   * Full consultation state
   *
   * This is the polling fallback for socket loss. Every screen must be correct if
   * all sockets are silently dropped (spec P3).
   */
  getConsultation(params: GetConsultationParams, options?: RequestOptions): Promise<Consultation> {
    return performRequest<Consultation>(this.options, {
      method: 'get',
      path: `/consultations/${encodeURIComponent(String(params.consultationId))}`,
      options,
    });
  }

  /**
   * POST /consultations/{consultationId}/ring
   *
   * Start ringing the doctor
   *
   * Fired by the server after payment capture, not by the client. Fans out the
   * Socket.io event and the high-priority FCM data message in parallel and
   * schedules the CONSULTATION_TIMEOUT_MS timeout job.
   */
  ringConsultation(params: RingConsultationParams, options?: RequestOptions): Promise<Consultation> {
    return performRequest<Consultation>(this.options, {
      method: 'post',
      path: `/consultations/${encodeURIComponent(String(params.consultationId))}/ring`,
      options,
    });
  }

  /**
   * POST /consultations/{consultationId}/accept
   *
   * Doctor accepts the call
   *
   * Idempotent (spec P4). The database transition is the accept; the socket event
   * is only a hint that the ring happened. Answers `409 ALREADY_TIMED_OUT` if the
   * timeout job won the race, `409 ALREADY_ACCEPTED` on a duplicate accept from a
   * different session.
   */
  acceptConsultation(params: AcceptConsultationParams, options?: RequestOptions): Promise<Consultation> {
    return performRequest<Consultation>(this.options, {
      method: 'post',
      path: `/consultations/${encodeURIComponent(String(params.consultationId))}/accept`,
      options,
    });
  }

  /**
   * POST /consultations/{consultationId}/reject
   *
   * Doctor rejects the call
   *
   * Triggers a refund for a paid consultation. Free follow-ups are skipped.
   */
  rejectConsultation(params: RejectConsultationParams, options?: RequestOptions): Promise<Consultation> {
    return performRequest<Consultation>(this.options, {
      method: 'post',
      path: `/consultations/${encodeURIComponent(String(params.consultationId))}/reject`,
      body: params.body,
      options,
    });
  }

  /**
   * POST /consultations/{consultationId}/cancel
   *
   * Patient cancels
   *
   * Only permitted before `in_call`.
   */
  cancelConsultation(params: CancelConsultationParams, options?: RequestOptions): Promise<Consultation> {
    return performRequest<Consultation>(this.options, {
      method: 'post',
      path: `/consultations/${encodeURIComponent(String(params.consultationId))}/cancel`,
      body: params.body,
      options,
    });
  }

  /**
   * POST /consultations/{consultationId}/join
   *
   * Issue an Agora token for this consultation
   *
   * Rejected unless the status is `accepted` or `in_call`. `uid` is derived by the
   * shared `agoraUid` function so both participants land in the same room — a
   * mismatch is silent and looks like "the other person never joined".
   */
  joinConsultation(params: JoinConsultationParams, options?: RequestOptions): Promise<JoinResponse> {
    return performRequest<JoinResponse>(this.options, {
      method: 'post',
      path: `/consultations/${encodeURIComponent(String(params.consultationId))}/join`,
      options,
    });
  }

  /**
   * POST /consultations/{consultationId}/heartbeat
   *
   * Keep the call alive
   */
  heartbeatConsultation(params: HeartbeatConsultationParams, options?: RequestOptions): Promise<Consultation> {
    return performRequest<Consultation>(this.options, {
      method: 'post',
      path: `/consultations/${encodeURIComponent(String(params.consultationId))}/heartbeat`,
      options,
    });
  }

  /**
   * POST /consultations/{consultationId}/leave
   *
   * Record a participant leaving
   *
   * Does not end the consultation — a dropped network is not a completed call.
   */
  leaveConsultation(params: LeaveConsultationParams, options?: RequestOptions): Promise<Consultation> {
    return performRequest<Consultation>(this.options, {
      method: 'post',
      path: `/consultations/${encodeURIComponent(String(params.consultationId))}/leave`,
      options,
    });
  }

  /**
   * POST /consultations/{consultationId}/complete
   *
   * Doctor ends the consultation
   *
   * Grants the follow-up plan in the same transaction (spec P6).
   */
  completeConsultation(params: CompleteConsultationParams, options?: RequestOptions): Promise<Consultation> {
    return performRequest<Consultation>(this.options, {
      method: 'post',
      path: `/consultations/${encodeURIComponent(String(params.consultationId))}/complete`,
      options,
    });
  }

  /**
   * POST /consultations/{consultationId}/report-failure
   *
   * Report a video failure
   *
   * Moves to `failed` and queues refund evaluation. Idempotent.
   */
  reportConsultationFailure(params: ReportConsultationFailureParams, options?: RequestOptions): Promise<Consultation> {
    return performRequest<Consultation>(this.options, {
      method: 'post',
      path: `/consultations/${encodeURIComponent(String(params.consultationId))}/report-failure`,
      body: params.body,
      options,
    });
  }

  /**
   * POST /consultations/{consultationId}/review
   *
   * Review a completed consultation
   *
   * Only creatable when the consultation status is `completed`. One per consultation.
   */
  createReview(params: CreateReviewParams, options?: RequestOptions): Promise<Review> {
    return performRequest<Review>(this.options, {
      method: 'post',
      path: `/consultations/${encodeURIComponent(String(params.consultationId))}/review`,
      body: params.body,
      options,
    });
  }

  /**
   * GET /doctors/me/consultations/ringing
   *
   * Pending rings for the calling doctor
   *
   * Dashboard-load recovery: a doctor who missed the socket event sees the pending
   * ring here. This is the REST equivalent of `consultation:ring` (spec P3).
   */
  listRingingConsultations(options?: RequestOptions): Promise<ConsultationList> {
    return performRequest<ConsultationList>(this.options, {
      method: 'get',
      path: '/doctors/me/consultations/ringing',
      options,
    });
  }

  /**
   * POST /doctors/me/end-active-calls
   *
   * Force-end the calling doctor's stuck calls
   */
  endActiveCalls(options?: RequestOptions): Promise<CountResponse> {
    return performRequest<CountResponse>(this.options, {
      method: 'post',
      path: '/doctors/me/end-active-calls',
      options,
    });
  }

  /**
   * GET /consultations/{consultationId}/patient-context
   *
   * The patient's clinical history, for the practitioner in the call
   *
   * Everything a Vaidya needs about the person in front of them, without leaving the
   * consultation screen: demographics, past consultations and diagnoses **including
   * those written by other practitioners**, past prescriptions, and uploaded reports.
   *
   * Cross-doctor history is attributed to the practitioner who wrote it, and **every
   * read writes an audit row**. That pairing is what makes it defensible: a Vaidya
   * needs to know what a colleague prescribed last month, and the platform needs to
   * be able to say afterwards who looked and when.
   *
   * Deliberately absent: medicine reminders and the dose log. Those are the
   * patient's own record about themselves and have no doctor-facing route anywhere.
   */
  getConsultationPatientContext(params: GetConsultationPatientContextParams, options?: RequestOptions): Promise<PatientContext> {
    return performRequest<PatientContext>(this.options, {
      method: 'get',
      path: `/consultations/${encodeURIComponent(String(params.consultationId))}/patient-context`,
      options,
    });
  }

  /** GET /consultations/{consultationId}/notes */
  getConsultationNotes(params: GetConsultationNotesParams, options?: RequestOptions): Promise<ConsultationNotes> {
    return performRequest<ConsultationNotes>(this.options, {
      method: 'get',
      path: `/consultations/${encodeURIComponent(String(params.consultationId))}/notes`,
      options,
    });
  }

  /** PUT /consultations/{consultationId}/notes */
  saveConsultationNotes(params: SaveConsultationNotesParams, options?: RequestOptions): Promise<ConsultationNotes> {
    return performRequest<ConsultationNotes>(this.options, {
      method: 'put',
      path: `/consultations/${encodeURIComponent(String(params.consultationId))}/notes`,
      body: params.body,
      options,
    });
  }

  /**
   * GET /consultations/{consultationId}/reports
   *
   * Reports the patient attached to this consultation
   *
   * A doctor can read only reports attached to a consultation they are a party to.
   * Enforced in the service, plus short-TTL signed URLs.
   */
  listConsultationReports(params: ListConsultationReportsParams, options?: RequestOptions): Promise<MedicalReportList> {
    return performRequest<MedicalReportList>(this.options, {
      method: 'get',
      path: `/consultations/${encodeURIComponent(String(params.consultationId))}/reports`,
      options,
    });
  }

  /**
   * GET /reports/{reportId}
   *
   * One medical report, with a freshly signed URL
   *
   * `fileUrl` is minted per request and lives two minutes, so this is called when a
   * document is opened rather than when a list is rendered. A URL that outlives the
   * authorisation check is a capability anybody who saw it once keeps.
   *
   * Answers 404 — never 403 — to a caller who may not read it, so the endpoint
   * cannot be used to discover which report ids exist.
   */
  getReport(params: GetReportParams, options?: RequestOptions): Promise<MedicalReport> {
    return performRequest<MedicalReport>(this.options, {
      method: 'get',
      path: `/reports/${encodeURIComponent(String(params.reportId))}`,
      options,
    });
  }

  /**
   * GET /patients/{patientId}/diagnosis-history
   *
   * Past diagnoses for a patient
   *
   * The caller must share at least one consultation with the patient.
   */
  getPatientDiagnosisHistory(params: GetPatientDiagnosisHistoryParams, options?: RequestOptions): Promise<DiagnosisHistoryList> {
    return performRequest<DiagnosisHistoryList>(this.options, {
      method: 'get',
      path: `/patients/${encodeURIComponent(String(params.patientId))}/diagnosis-history`,
      options,
    });
  }

  /**
   * GET /consultations/{consultationId}/prescriptions
   *
   * Prescriptions issued from this consultation
   *
   * Oldest first, and **superseded ones are included**. A correction does not delete
   * what it replaces — a pharmacist may be holding a printout of the earlier one,
   * and a record that quietly disappears cannot be reconciled with paper.
   */
  listConsultationPrescriptions(params: ListConsultationPrescriptionsParams, options?: RequestOptions): Promise<PrescriptionList> {
    return performRequest<PrescriptionList>(this.options, {
      method: 'get',
      path: `/consultations/${encodeURIComponent(String(params.consultationId))}/prescriptions`,
      options,
    });
  }

  /**
   * POST /consultations/{consultationId}/prescriptions
   *
   * Issue a digital prescription
   *
   * Immutable once issued — a correction creates a new prescription whose
   * `supersedesId` points at the old one. The snapshot carries the Vaidya's name,
   * qualifications and registration number (Telemedicine Practice Guidelines 2020).
   */
  createPrescription(params: CreatePrescriptionParams, options?: RequestOptions): Promise<Prescription> {
    return performRequest<Prescription>(this.options, {
      method: 'post',
      path: `/consultations/${encodeURIComponent(String(params.consultationId))}/prescriptions`,
      body: params.body,
      options,
    });
  }

  /**
   * POST /consultations/{consultationId}/prescriptions/upload
   *
   * Attach a scanned prescription
   */
  uploadPrescription(params: UploadPrescriptionParams, options?: RequestOptions): Promise<Prescription> {
    return performRequest<Prescription>(this.options, {
      method: 'post',
      path: `/consultations/${encodeURIComponent(String(params.consultationId))}/prescriptions/upload`,
      body: params.body,
      options,
    });
  }

  /** GET /prescriptions/{prescriptionId} */
  getPrescription(params: GetPrescriptionParams, options?: RequestOptions): Promise<Prescription> {
    return performRequest<Prescription>(this.options, {
      method: 'get',
      path: `/prescriptions/${encodeURIComponent(String(params.prescriptionId))}`,
      options,
    });
  }

  /**
   * GET /prescriptions/{prescriptionId}/pdf
   *
   * Short-lived signed URL for the prescription PDF
   */
  getPrescriptionPdf(params: GetPrescriptionPdfParams, options?: RequestOptions): Promise<SignedUrl> {
    return performRequest<SignedUrl>(this.options, {
      method: 'get',
      path: `/prescriptions/${encodeURIComponent(String(params.prescriptionId))}/pdf`,
      options,
    });
  }

  /**
   * GET /prescriptions/{prescriptionId}/purchasable
   *
   * Prescribed medicines priced against today's catalogue
   *
   * Joins the prescription's medicines to the live catalogue so the patient sees
   * price, stock and availability beside what their Vaidya wrote. Medicines we do
   * not sell are returned marked unavailable rather than dropped — the buy screen
   * must not disagree with the document.
   *
   * Read-only. Adding to the basket is `POST /cart/items` or
   * `POST /prescriptions/{id}/to-cart`; nothing here touches the cart.
   */
  getPurchasablePrescription(params: GetPurchasablePrescriptionParams, options?: RequestOptions): Promise<PurchasablePrescription> {
    return performRequest<PurchasablePrescription>(this.options, {
      method: 'get',
      path: `/prescriptions/${encodeURIComponent(String(params.prescriptionId))}/purchasable`,
      options,
    });
  }

  /**
   * POST /prescriptions/{prescriptionId}/to-cart
   *
   * Push catalogue medicines from a prescription into the patient's cart
   */
  pushPrescriptionToCart(params: PushPrescriptionToCartParams, options?: RequestOptions): Promise<Cart> {
    return performRequest<Cart>(this.options, {
      method: 'post',
      path: `/prescriptions/${encodeURIComponent(String(params.prescriptionId))}/to-cart`,
      options,
    });
  }

  /** GET /doctors/me/profile */
  getMyDoctorProfile(options?: RequestOptions): Promise<DoctorProfile> {
    return performRequest<DoctorProfile>(this.options, {
      method: 'get',
      path: '/doctors/me/profile',
      options,
    });
  }

  /**
   * PATCH /doctors/me/profile
   *
   * A fee change creates a `pendingFeeChange` for admin approval; it does not
   * apply immediately, so an in-flight booking cannot be repriced under the patient.
   */
  updateMyDoctorProfile(params: UpdateMyDoctorProfileParams, options?: RequestOptions): Promise<DoctorProfile> {
    return performRequest<DoctorProfile>(this.options, {
      method: 'patch',
      path: '/doctors/me/profile',
      body: params.body,
      options,
    });
  }

  /** GET /doctors/me/availability */
  getMyAvailability(options?: RequestOptions): Promise<DoctorAvailability> {
    return performRequest<DoctorAvailability>(this.options, {
      method: 'get',
      path: '/doctors/me/availability',
      options,
    });
  }

  /** PUT /doctors/me/availability */
  saveMyAvailability(params: SaveMyAvailabilityParams, options?: RequestOptions): Promise<DoctorAvailability> {
    return performRequest<DoctorAvailability>(this.options, {
      method: 'put',
      path: '/doctors/me/availability',
      body: params.body,
      options,
    });
  }

  /**
   * GET /doctors/me/presence
   *
   * The doctor's own effective presence
   *
   * The same computed status a patient sees, plus the doctor's own
   * `manualOverride` and last heartbeat. The dashboard renders from this on the
   * server, so a doctor who opens it sees their real status immediately rather
   * than a placeholder that corrects itself once a socket connects.
   *
   * This is also the REST equivalent of `presence:update` for the doctor's own
   * row — a client that missed the event recovers by calling it (spec P3).
   */
  getMyPresence(options?: RequestOptions): Promise<DoctorPresence> {
    return performRequest<DoctorPresence>(this.options, {
      method: 'get',
      path: '/doctors/me/presence',
      options,
    });
  }

  /**
   * PUT /doctors/me/presence
   *
   * Manual presence override
   *
   * Sets `manualOverride`. The effective status is computed per request from the
   * override, the schedule and the last heartbeat — it is never stored.
   */
  setMyPresence(params: SetMyPresenceParams, options?: RequestOptions): Promise<DoctorPresence> {
    return performRequest<DoctorPresence>(this.options, {
      method: 'put',
      path: '/doctors/me/presence',
      body: params.body,
      options,
    });
  }

  /** GET /doctors/me/dashboard */
  getMyDoctorDashboard(options?: RequestOptions): Promise<DoctorDashboard> {
    return performRequest<DoctorDashboard>(this.options, {
      method: 'get',
      path: '/doctors/me/dashboard',
      options,
    });
  }

  /** GET /doctors/me/consultations */
  listMyDoctorConsultations(params: ListMyDoctorConsultationsParams, options?: RequestOptions): Promise<ConsultationList> {
    return performRequest<ConsultationList>(this.options, {
      method: 'get',
      path: '/doctors/me/consultations',
      query: {
        page: params.page,
        limit: params.limit,
        status: params.status,
        from: params.from,
        to: params.to,
      },
      options,
    });
  }

  /** GET /doctors/me/earnings */
  getMyEarnings(params: GetMyEarningsParams, options?: RequestOptions): Promise<EarningsReport> {
    return performRequest<EarningsReport>(this.options, {
      method: 'get',
      path: '/doctors/me/earnings',
      query: {
        from: params.from,
        to: params.to,
      },
      options,
    });
  }

  /**
   * GET /doctors/me/payout-details
   *
   * The masked form of where consultation fees are sent
   *
   * Masked, always. A practitioner sees `method`, the last four characters and the
   * bank name — enough to recognise which account is on file, and not enough to be
   * worth stealing from a screenshot. The stored values are encrypted and there is
   * no endpoint that decrypts them for a practitioner, including this one.
   */
  getMyPayoutDetails(options?: RequestOptions): Promise<PayoutDetailsSummary> {
    return performRequest<PayoutDetailsSummary>(this.options, {
      method: 'get',
      path: '/doctors/me/payout-details',
      options,
    });
  }

  /**
   * PUT /doctors/me/payout-details
   *
   * Replaces what is on file. Not gated by admin approval — where a practitioner is
   * paid is their own arrangement and is invisible to patients, so a review queue
   * would add delay to somebody's income without protecting anybody.
   */
  setMyPayoutDetails(params: SetMyPayoutDetailsParams, options?: RequestOptions): Promise<PayoutDetailsSummary> {
    return performRequest<PayoutDetailsSummary>(this.options, {
      method: 'put',
      path: '/doctors/me/payout-details',
      body: params.body,
      options,
    });
  }

  /** GET /doctors/me/profile-changes */
  listMyProfileChanges(params: ListMyProfileChangesParams, options?: RequestOptions): Promise<DoctorProfileChangeList> {
    return performRequest<DoctorProfileChangeList>(this.options, {
      method: 'get',
      path: '/doctors/me/profile-changes',
      query: {
        page: params.page,
        limit: params.limit,
      },
      options,
    });
  }

  /**
   * POST /doctors/me/profile-changes
   *
   * Request a change to reviewable profile information
   *
   * The approved profile is untouched by this. Patients keep seeing the current
   * values — the current fee, the current specialisations — until an admin approves,
   * which is the entire point: a practitioner cannot change what a patient is
   * choosing them on, or paying, without review.
   *
   * One open request per practitioner, enforced by a unique partial index. A second
   * submission while one is pending answers 409 rather than silently replacing it.
   */
  submitProfileChange(params: SubmitProfileChangeParams, options?: RequestOptions): Promise<DoctorProfileChange> {
    return performRequest<DoctorProfileChange>(this.options, {
      method: 'post',
      path: '/doctors/me/profile-changes',
      body: params.body,
      options,
    });
  }

  /**
   * GET /doctors/me/patients
   *
   * Patients this practitioner has actually treated
   *
   * Derived from the practitioner's own consultations — there is no patient id
   * parameter through which the list could be widened. A booking that was rejected
   * or timed out does not create a treatment relationship, so only consultations
   * that reached `in_call` or `completed` count.
   */
  listMyPatients(params: ListMyPatientsParams, options?: RequestOptions): Promise<DoctorPatientList> {
    return performRequest<DoctorPatientList>(this.options, {
      method: 'get',
      path: '/doctors/me/patients',
      query: {
        page: params.page,
        limit: params.limit,
        q: params.q,
      },
      options,
    });
  }

  /**
   * GET /doctors/me/patients/{patientId}
   *
   * Refused with **404, not 403**, for a patient this practitioner has never
   * treated — a 403 would confirm the patient exists, turning this into a directory.
   */
  getMyPatientContext(params: GetMyPatientContextParams, options?: RequestOptions): Promise<PatientContext> {
    return performRequest<PatientContext>(this.options, {
      method: 'get',
      path: `/doctors/me/patients/${encodeURIComponent(String(params.patientId))}`,
      options,
    });
  }

  /**
   * GET /doctors/me/payouts
   *
   * The practitioner's own payout history
   *
   * Read-only. A practitioner can see what has been paid and what is still pending,
   * and can change neither — payouts are recorded by the company after an external
   * transfer, and a doctor marking their own payout paid would be the platform
   * believing the payee.
   */
  listMyPayouts(params: ListMyPayoutsParams, options?: RequestOptions): Promise<DoctorPayoutList> {
    return performRequest<DoctorPayoutList>(this.options, {
      method: 'get',
      path: '/doctors/me/payouts',
      query: {
        page: params.page,
        limit: params.limit,
      },
      options,
    });
  }

  /**
   * GET /doctors/{doctorId}/reviews
   *
   * No authentication required.
   */
  listDoctorReviews(params: ListDoctorReviewsParams, options?: RequestOptions): Promise<ReviewList> {
    return performRequest<ReviewList>(this.options, {
      method: 'get',
      path: `/doctors/${encodeURIComponent(String(params.doctorId))}/reviews`,
      query: {
        page: params.page,
        limit: params.limit,
      },
      options,
    });
  }

  /**
   * GET /cart
   *
   * The caller's cart, priced live
   *
   * Prices are never stored on the cart — they are read live from the catalogue so
   * a stale cart cannot lock in an old price. Flags out-of-stock and
   * prescription-gated items.
   */
  getCart(options?: RequestOptions): Promise<Cart> {
    return performRequest<Cart>(this.options, {
      method: 'get',
      path: '/cart',
      options,
    });
  }

  /** POST /cart/items */
  addCartItem(params: AddCartItemParams, options?: RequestOptions): Promise<Cart> {
    return performRequest<Cart>(this.options, {
      method: 'post',
      path: '/cart/items',
      body: params.body,
      options,
    });
  }

  /** PATCH /cart/items/{productId} */
  updateCartItem(params: UpdateCartItemParams, options?: RequestOptions): Promise<Cart> {
    return performRequest<Cart>(this.options, {
      method: 'patch',
      path: `/cart/items/${encodeURIComponent(String(params.productId))}`,
      body: params.body,
      options,
    });
  }

  /** DELETE /cart/items/{productId} */
  removeCartItem(params: RemoveCartItemParams, options?: RequestOptions): Promise<Cart> {
    return performRequest<Cart>(this.options, {
      method: 'delete',
      path: `/cart/items/${encodeURIComponent(String(params.productId))}`,
      options,
    });
  }

  /**
   * POST /checkout/quote
   *
   * Price a cart against an address
   *
   * No side effects. Never reserves stock and never creates an order.
   */
  quoteCheckout(params: QuoteCheckoutParams, options?: RequestOptions): Promise<CheckoutQuote> {
    return performRequest<CheckoutQuote>(this.options, {
      method: 'post',
      path: '/checkout/quote',
      body: params.body,
      options,
    });
  }

  /**
   * POST /checkout/order
   *
   * Reserve stock and create the order
   *
   * Takes a 10-minute Redis reservation, creates the order in `pending_payment`
   * and the matching Razorpay order. Stock is decremented in the same transaction
   * as `pending_payment -> confirmed`, which only the webhook can trigger.
   */
  createCheckoutOrder(params: CreateCheckoutOrderParams, options?: RequestOptions): Promise<CheckoutOrderResponse> {
    return performRequest<CheckoutOrderResponse>(this.options, {
      method: 'post',
      path: '/checkout/order',
      body: params.body,
      options,
    });
  }

  /**
   * GET /orders/{orderId}
   *
   * The REST equivalent of the `order:status` socket event.
   */
  getOrder(params: GetOrderParams, options?: RequestOptions): Promise<Order> {
    return performRequest<Order>(this.options, {
      method: 'get',
      path: `/orders/${encodeURIComponent(String(params.orderId))}`,
      options,
    });
  }

  /**
   * POST /orders/{orderId}/cancel
   *
   * Allowed until `packed`. Restores stock.
   */
  cancelOrder(params: CancelOrderParams, options?: RequestOptions): Promise<Order> {
    return performRequest<Order>(this.options, {
      method: 'post',
      path: `/orders/${encodeURIComponent(String(params.orderId))}/cancel`,
      body: params.body,
      options,
    });
  }

  /**
   * GET /orders/{orderId}/invoice
   *
   * Short-lived signed URL for the GST invoice
   */
  getOrderInvoice(params: GetOrderInvoiceParams, options?: RequestOptions): Promise<SignedUrl> {
    return performRequest<SignedUrl>(this.options, {
      method: 'get',
      path: `/orders/${encodeURIComponent(String(params.orderId))}/invoice`,
      options,
    });
  }

  /**
   * POST /payments/order
   *
   * Create a Razorpay order for the client SDK
   */
  createPaymentOrder(params: CreatePaymentOrderParams, options?: RequestOptions): Promise<PaymentOrderResponse> {
    return performRequest<PaymentOrderResponse>(this.options, {
      method: 'post',
      path: '/payments/order',
      body: params.body,
      options,
    });
  }

  /**
   * POST /payments/sandbox/capture
   *
   * Confirm a sandbox payment (development only)
   *
   * Only available when the API runs the local payment sandbox. Delivers a signed
   * `payment.captured` webhook internally so localhost development does not require
   * manually posting to `/webhooks/razorpay`.
   */
  simulateSandboxPaymentCapture(params: SimulateSandboxPaymentCaptureParams, options?: RequestOptions): Promise<Acknowledgement> {
    return performRequest<Acknowledgement>(this.options, {
      method: 'post',
      path: '/payments/sandbox/capture',
      body: params.body,
      options,
    });
  }

  /**
   * POST /payments/verify
   *
   * Client-side signature check
   *
   * **Updates UI state only.** This endpoint never marks anything paid
   * (CLAUDE.md rule 4) — only the webhook captures a payment. The v1 bug class
   * this closes: a patient whose browser crashed after paying but before the
   * success callback still gets their consultation.
   */
  verifyPayment(params: VerifyPaymentParams, options?: RequestOptions): Promise<VerifyPaymentResponse> {
    return performRequest<VerifyPaymentResponse>(this.options, {
      method: 'post',
      path: '/payments/verify',
      body: params.body,
      options,
    });
  }

  /**
   * POST /webhooks/razorpay
   *
   * The only thing that captures a payment
   *
   * Unauthenticated at the JWT layer and HMAC-verified instead. Handles
   * `payment.captured`, `payment.failed` and `refund.processed`. Idempotent:
   * a duplicate `payment.captured` for the same payment is a no-op.
   *
   *
   * No authentication required.
   */
  handleRazorpayWebhook(params: HandleRazorpayWebhookParams, options?: RequestOptions): Promise<Acknowledgement> {
    return performRequest<Acknowledgement>(this.options, {
      method: 'post',
      path: '/webhooks/razorpay',
      headers: {
        "X-Razorpay-Signature": String(params.xRazorpaySignature),
      },
      body: params.body,
      options,
    });
  }

  /** GET /admin/dashboard */
  getAdminDashboard(options?: RequestOptions): Promise<AdminDashboard> {
    return performRequest<AdminDashboard>(this.options, {
      method: 'get',
      path: '/admin/dashboard',
      options,
    });
  }

  /** GET /admin/doctors */
  adminListDoctors(params: AdminListDoctorsParams, options?: RequestOptions): Promise<DoctorList> {
    return performRequest<DoctorList>(this.options, {
      method: 'get',
      path: '/admin/doctors',
      query: {
        page: params.page,
        limit: params.limit,
        verificationStatus: params.verificationStatus,
        q: params.q,
      },
      options,
    });
  }

  /**
   * POST /admin/doctors
   *
   * Doctors are admin-created, never self-registered
   */
  adminCreateDoctor(params: AdminCreateDoctorParams, options?: RequestOptions): Promise<DoctorProfile> {
    return performRequest<DoctorProfile>(this.options, {
      method: 'post',
      path: '/admin/doctors',
      body: params.body,
      options,
    });
  }

  /**
   * GET /admin/doctors/{doctorId}
   *
   * Everything needed to verify a registration
   *
   * Profile, contact, availability, both consent records, and the verification
   * documents as **short-TTL signed URLs minted for this request**. Nothing here is
   * reachable from any public or practitioner-facing payload.
   */
  adminGetDoctor(params: AdminGetDoctorParams, options?: RequestOptions): Promise<AdminDoctorDetail> {
    return performRequest<AdminDoctorDetail>(this.options, {
      method: 'get',
      path: `/admin/doctors/${encodeURIComponent(String(params.doctorId))}`,
      options,
    });
  }

  /**
   * PATCH /admin/doctors/{doctorId}
   *
   * Verification and suspension. Every mutation is audited (spec P7).
   */
  adminUpdateDoctor(params: AdminUpdateDoctorParams, options?: RequestOptions): Promise<DoctorProfile> {
    return performRequest<DoctorProfile>(this.options, {
      method: 'patch',
      path: `/admin/doctors/${encodeURIComponent(String(params.doctorId))}`,
      body: params.body,
      options,
    });
  }

  /**
   * GET /admin/doctors/{doctorId}/payout-details
   *
   * Decrypt a practitioner's payout details, and record that it happened
   *
   * The **only** endpoint anywhere that returns these in plaintext. It writes
   * `doctor.payout_details.viewed` to the audit log before it answers — reading
   * somebody's bank account should leave a trace, and one that cannot be turned off
   * by whoever is doing the reading.
   */
  adminGetDoctorPayoutDetails(params: AdminGetDoctorPayoutDetailsParams, options?: RequestOptions): Promise<PayoutDetailsFull> {
    return performRequest<PayoutDetailsFull>(this.options, {
      method: 'get',
      path: `/admin/doctors/${encodeURIComponent(String(params.doctorId))}/payout-details`,
      options,
    });
  }

  /** GET /admin/profile-changes */
  adminListProfileChanges(params: AdminListProfileChangesParams, options?: RequestOptions): Promise<DoctorProfileChangeList> {
    return performRequest<DoctorProfileChangeList>(this.options, {
      method: 'get',
      path: '/admin/profile-changes',
      query: {
        page: params.page,
        limit: params.limit,
        status: params.status,
      },
      options,
    });
  }

  /**
   * POST /admin/profile-changes/{changeId}/approve
   *
   * Applies the requested fields across `users` and `doctorProfiles` in one
   * transaction — a name lives on one and everything else on the other, and a
   * half-applied change would leave a practitioner's prescriptions carrying a name
   * that no longer matches their profile.
   */
  adminApproveProfileChange(params: AdminApproveProfileChangeParams, options?: RequestOptions): Promise<DoctorProfileChange> {
    return performRequest<DoctorProfileChange>(this.options, {
      method: 'post',
      path: `/admin/profile-changes/${encodeURIComponent(String(params.changeId))}/approve`,
      body: params.body,
      options,
    });
  }

  /**
   * POST /admin/profile-changes/{changeId}/reject
   *
   * The approved profile survives untouched. The request stays on file with the
   * reviewer's note so the practitioner can correct it and submit again.
   */
  adminRejectProfileChange(params: AdminRejectProfileChangeParams, options?: RequestOptions): Promise<DoctorProfileChange> {
    return performRequest<DoctorProfileChange>(this.options, {
      method: 'post',
      path: `/admin/profile-changes/${encodeURIComponent(String(params.changeId))}/reject`,
      body: params.body,
      options,
    });
  }

  /** GET /admin/franchises */
  adminListFranchises(params: AdminListFranchisesParams, options?: RequestOptions): Promise<FranchiseList> {
    return performRequest<FranchiseList>(this.options, {
      method: 'get',
      path: '/admin/franchises',
      query: {
        page: params.page,
        limit: params.limit,
        q: params.q,
        state: params.state,
        district: params.district,
        status: params.status,
      },
      options,
    });
  }

  /** POST /admin/franchises */
  adminCreateFranchise(params: AdminCreateFranchiseParams, options?: RequestOptions): Promise<Franchise> {
    return performRequest<Franchise>(this.options, {
      method: 'post',
      path: '/admin/franchises',
      body: params.body,
      options,
    });
  }

  /**
   * GET /admin/franchises/facets
   *
   * The states and districts actually present
   *
   * Declared before `/{franchiseId}` so the router does not read `facets` as an id.
   */
  adminFranchiseFacets(options?: RequestOptions): Promise<FranchiseFacets> {
    return performRequest<FranchiseFacets>(this.options, {
      method: 'get',
      path: '/admin/franchises/facets',
      options,
    });
  }

  /** GET /admin/franchises/{franchiseId} */
  adminGetFranchise(params: AdminGetFranchiseParams, options?: RequestOptions): Promise<Franchise> {
    return performRequest<Franchise>(this.options, {
      method: 'get',
      path: `/admin/franchises/${encodeURIComponent(String(params.franchiseId))}`,
      options,
    });
  }

  /** PATCH /admin/franchises/{franchiseId} */
  adminUpdateFranchise(params: AdminUpdateFranchiseParams, options?: RequestOptions): Promise<Franchise> {
    return performRequest<Franchise>(this.options, {
      method: 'patch',
      path: `/admin/franchises/${encodeURIComponent(String(params.franchiseId))}`,
      body: params.body,
      options,
    });
  }

  /** GET /admin/banners */
  adminListBanners(params: AdminListBannersParams, options?: RequestOptions): Promise<LandingBannerList> {
    return performRequest<LandingBannerList>(this.options, {
      method: 'get',
      path: '/admin/banners',
      query: {
        page: params.page,
        limit: params.limit,
      },
      options,
    });
  }

  /** POST /admin/banners */
  adminCreateBanner(params: AdminCreateBannerParams, options?: RequestOptions): Promise<LandingBanner> {
    return performRequest<LandingBanner>(this.options, {
      method: 'post',
      path: '/admin/banners',
      body: params.body,
      options,
    });
  }

  /** PATCH /admin/banners/{bannerId} */
  adminUpdateBanner(params: AdminUpdateBannerParams, options?: RequestOptions): Promise<LandingBanner> {
    return performRequest<LandingBanner>(this.options, {
      method: 'patch',
      path: `/admin/banners/${encodeURIComponent(String(params.bannerId))}`,
      body: params.body,
      options,
    });
  }

  /** DELETE /admin/banners/{bannerId} */
  adminDeleteBanner(params: AdminDeleteBannerParams, options?: RequestOptions): Promise<Acknowledgement> {
    return performRequest<Acknowledgement>(this.options, {
      method: 'delete',
      path: `/admin/banners/${encodeURIComponent(String(params.bannerId))}`,
      options,
    });
  }

  /**
   * GET /admin/landing-sections
   *
   * Every key, including ones never configured — an admin needs to see what *can* be
   * overridden, not only what has been.
   */
  adminListLandingSections(options?: RequestOptions): Promise<LandingSectionList> {
    return performRequest<LandingSectionList>(this.options, {
      method: 'get',
      path: '/admin/landing-sections',
      options,
    });
  }

  /**
   * PUT /admin/landing-sections/{sectionKey}
   *
   * A null field clears the override and returns that surface to the built-in copy
   * in the message files.
   */
  adminUpdateLandingSection(params: AdminUpdateLandingSectionParams, options?: RequestOptions): Promise<LandingSection> {
    return performRequest<LandingSection>(this.options, {
      method: 'put',
      path: `/admin/landing-sections/${encodeURIComponent(String(params.sectionKey))}`,
      body: params.body,
      options,
    });
  }

  /**
   * GET /admin/consultations
   *
   * Live monitor and stuck-call detection
   */
  adminListConsultations(params: AdminListConsultationsParams, options?: RequestOptions): Promise<ConsultationList> {
    return performRequest<ConsultationList>(this.options, {
      method: 'get',
      path: '/admin/consultations',
      query: {
        page: params.page,
        limit: params.limit,
        status: params.status,
        stuck: params.stuck,
      },
      options,
    });
  }

  /** POST /admin/consultations/{consultationId}/force-end */
  adminForceEndConsultation(params: AdminForceEndConsultationParams, options?: RequestOptions): Promise<Consultation> {
    return performRequest<Consultation>(this.options, {
      method: 'post',
      path: `/admin/consultations/${encodeURIComponent(String(params.consultationId))}/force-end`,
      body: params.body,
      options,
    });
  }

  /** GET /admin/products */
  adminListProducts(params: AdminListProductsParams, options?: RequestOptions): Promise<ProductList> {
    return performRequest<ProductList>(this.options, {
      method: 'get',
      path: '/admin/products',
      query: {
        page: params.page,
        limit: params.limit,
        q: params.q,
        lowStock: params.lowStock,
      },
      options,
    });
  }

  /** POST /admin/products */
  adminCreateProduct(params: AdminCreateProductParams, options?: RequestOptions): Promise<Product> {
    return performRequest<Product>(this.options, {
      method: 'post',
      path: '/admin/products',
      body: params.body,
      options,
    });
  }

  /** PATCH /admin/products/{productId} */
  adminUpdateProduct(params: AdminUpdateProductParams, options?: RequestOptions): Promise<Product> {
    return performRequest<Product>(this.options, {
      method: 'patch',
      path: `/admin/products/${encodeURIComponent(String(params.productId))}`,
      body: params.body,
      options,
    });
  }

  /**
   * DELETE /admin/products/{productId}
   *
   * Soft delete — `_deleted` on a user-facing record, never a hard delete.
   */
  adminDeleteProduct(params: AdminDeleteProductParams, options?: RequestOptions): Promise<Acknowledgement> {
    return performRequest<Acknowledgement>(this.options, {
      method: 'delete',
      path: `/admin/products/${encodeURIComponent(String(params.productId))}`,
      options,
    });
  }

  /** POST /admin/products/{productId}/stock */
  adminAdjustStock(params: AdminAdjustStockParams, options?: RequestOptions): Promise<Product> {
    return performRequest<Product>(this.options, {
      method: 'post',
      path: `/admin/products/${encodeURIComponent(String(params.productId))}/stock`,
      body: params.body,
      options,
    });
  }

  /**
   * GET /admin/orders
   *
   * Fulfilment queue
   */
  adminListOrders(params: AdminListOrdersParams, options?: RequestOptions): Promise<OrderList> {
    return performRequest<OrderList>(this.options, {
      method: 'get',
      path: '/admin/orders',
      query: {
        page: params.page,
        limit: params.limit,
        status: params.status,
      },
      options,
    });
  }

  /**
   * PATCH /admin/orders/{orderId}/status
   *
   * Transitions go through the OrderService state machine. An illegal transition
   * throws; it does not silently no-op.
   */
  adminUpdateOrderStatus(params: AdminUpdateOrderStatusParams, options?: RequestOptions): Promise<Order> {
    return performRequest<Order>(this.options, {
      method: 'patch',
      path: `/admin/orders/${encodeURIComponent(String(params.orderId))}/status`,
      body: params.body,
      options,
    });
  }

  /**
   * POST /admin/orders/{orderId}/dispatch
   *
   * Book the shipment once the parcel is made up
   *
   * Hands the order to the configured delivery provider and records the tracking
   * details on it. With `ManualDeliveryProvider` — the default until a courier
   * account exists — this assigns an internal reference so the order can move
   * through the fulfilment states and the customer sees a tracking page.
   */
  adminDispatchOrder(params: AdminDispatchOrderParams, options?: RequestOptions): Promise<Acknowledgement> {
    return performRequest<Acknowledgement>(this.options, {
      method: 'post',
      path: `/admin/orders/${encodeURIComponent(String(params.orderId))}/dispatch`,
      options,
    });
  }

  /**
   * GET /admin/payouts/summary
   *
   * Pending and paid balances per practitioner
   *
   * Declared **before** `/admin/payouts/{payoutId}` on purpose — a router that
   * matched the parameterised path first would read `summary` as an id.
   */
  adminPayoutSummary(params: AdminPayoutSummaryParams, options?: RequestOptions): Promise<PayoutSummary> {
    return performRequest<PayoutSummary>(this.options, {
      method: 'get',
      path: '/admin/payouts/summary',
      query: {
        from: params.from,
        to: params.to,
      },
      options,
    });
  }

  /** GET /admin/payouts */
  adminListPayouts(params: AdminListPayoutsParams, options?: RequestOptions): Promise<DoctorPayoutList> {
    return performRequest<DoctorPayoutList>(this.options, {
      method: 'get',
      path: '/admin/payouts',
      query: {
        page: params.page,
        limit: params.limit,
        doctorId: params.doctorId,
        status: params.status,
      },
      options,
    });
  }

  /**
   * POST /admin/payouts
   *
   * Gather a practitioner's unpaid earnings into a payout batch
   *
   * Every consultation belongs to at most one payout, and that is enforced by a
   * **unique multikey index** on `consultationIds` rather than by a check — two
   * admins creating overlapping batches at the same moment is exactly the race an
   * application-level guard loses (CLAUDE.md rule 6).
   */
  adminCreatePayout(params: AdminCreatePayoutParams, options?: RequestOptions): Promise<DoctorPayout> {
    return performRequest<DoctorPayout>(this.options, {
      method: 'post',
      path: '/admin/payouts',
      body: params.body,
      options,
    });
  }

  /** PATCH /admin/payouts/{payoutId} */
  adminUpdatePayout(params: AdminUpdatePayoutParams, options?: RequestOptions): Promise<DoctorPayout> {
    return performRequest<DoctorPayout>(this.options, {
      method: 'patch',
      path: `/admin/payouts/${encodeURIComponent(String(params.payoutId))}`,
      body: params.body,
      options,
    });
  }

  /**
   * POST /admin/refunds
   *
   * Manual refund
   *
   * Idempotency is the unique sparse index on `consultationId`/`orderId`
   * (CLAUDE.md rule 6). A duplicate attempt fails at the database and is reported
   * as already refunded — it is not guarded by an application-level `if`.
   */
  adminCreateRefund(params: AdminCreateRefundParams, options?: RequestOptions): Promise<Refund> {
    return performRequest<Refund>(this.options, {
      method: 'post',
      path: '/admin/refunds',
      body: params.body,
      options,
    });
  }

  /** GET /admin/reviews */
  adminListReviews(params: AdminListReviewsParams, options?: RequestOptions): Promise<ReviewList> {
    return performRequest<ReviewList>(this.options, {
      method: 'get',
      path: '/admin/reviews',
      query: {
        page: params.page,
        limit: params.limit,
        status: params.status,
      },
      options,
    });
  }

  /** PATCH /admin/reviews/{reviewId} */
  adminModerateReview(params: AdminModerateReviewParams, options?: RequestOptions): Promise<Review> {
    return performRequest<Review>(this.options, {
      method: 'patch',
      path: `/admin/reviews/${encodeURIComponent(String(params.reviewId))}`,
      body: params.body,
      options,
    });
  }

  /** GET /admin/analytics/{metric} */
  getAdminAnalytics(params: GetAdminAnalyticsParams, options?: RequestOptions): Promise<AnalyticsReport> {
    return performRequest<AnalyticsReport>(this.options, {
      method: 'get',
      path: `/admin/analytics/${encodeURIComponent(String(params.metric))}`,
      query: {
        from: params.from,
        to: params.to,
      },
      options,
    });
  }

  /**
   * GET /admin/audit-logs
   *
   * Append-only. There is no update or delete path in the codebase.
   */
  adminListAuditLogs(params: AdminListAuditLogsParams, options?: RequestOptions): Promise<AuditLogList> {
    return performRequest<AuditLogList>(this.options, {
      method: 'get',
      path: '/admin/audit-logs',
      query: {
        page: params.page,
        limit: params.limit,
        action: params.action,
        entityType: params.entityType,
        actorId: params.actorId,
      },
      options,
    });
  }

  /** GET /admin/settings */
  getAdminSettings(options?: RequestOptions): Promise<Settings> {
    return performRequest<Settings>(this.options, {
      method: 'get',
      path: '/admin/settings',
      options,
    });
  }

  /** PUT /admin/settings */
  updateAdminSettings(params: UpdateAdminSettingsParams, options?: RequestOptions): Promise<Settings> {
    return performRequest<Settings>(this.options, {
      method: 'put',
      path: '/admin/settings',
      body: params.body,
      options,
    });
  }
}
