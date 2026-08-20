// GENERATED FILE — DO NOT EDIT.
//
// Produced by `pnpm generate:clients` from packages/contracts/openapi.yaml.
// Edit the spec and regenerate. CI regenerates and fails if this file changes,
// which is what stops the Flutter app drifting from the web app (spec 6.2).

import 'http.dart';
import 'models.dart';

/// The only way the Flutter app talks to the API. Hand-written HTTP calls against
/// these routes are not permitted (CLAUDE.md rule 7) — add the endpoint to
/// `openapi.yaml` and regenerate instead.
class DheergayushClient {
  DheergayushClient(this.transport);

  /// Convenience constructor for the common case.
  factory DheergayushClient.forBaseUrl(
    String baseUrl, {
    Future<String?> Function()? accessTokenProvider,
  }) =>
      DheergayushClient(
        ApiTransport(baseUrl: baseUrl, accessTokenProvider: accessTokenProvider),
      );

  final ApiTransport transport;

  void close() => transport.close();

  /// GET /health
  ///
  /// Liveness and dependency report
  ///
  /// Both dependency probes are real round trips. Answers 200 when healthy and
  /// 503 when degraded, with the same body either way — a status page needs the
  /// detail in both cases.
  ///
  ///
  /// No authentication required.
  Future<HealthReport> getHealth({
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/health',
      options: options,
    );
    return HealthReport.fromJson(result as Map<String, dynamic>);
  }

  /// POST /auth/session
  ///
  /// Exchange a Firebase ID token for our own JWT pair
  ///
  /// Verifies the token with Firebase, upserts the user, and issues our tokens.
  /// Firebase never touches the database (spec Section 3). Doctor and admin
  /// sessions additionally require `verification.status === 'verified'`.
  ///
  ///
  /// No authentication required.
  Future<SessionResponse> createSession({
    required CreateSessionRequest body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'post',
      '/auth/session',
      body: body.toJson(),
      options: options,
    );
    return SessionResponse.fromJson(result as Map<String, dynamic>);
  }

  /// POST /auth/login
  ///
  /// Sign in with email and password
  ///
  /// For returning users who set a password at registration. Returns the same
  /// `SessionResponse` as `/auth/session`. Answers `401 UNAUTHORIZED` with a
  /// generic message when the email or password is wrong.
  ///
  ///
  /// No authentication required.
  Future<SessionResponse> loginWithPassword({
    required LoginRequest body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'post',
      '/auth/login',
      body: body.toJson(),
      options: options,
    );
    return SessionResponse.fromJson(result as Map<String, dynamic>);
  }

  /// POST /auth/register
  ///
  /// Create an account with email and password
  ///
  /// Registration path until Firebase phone OTP is wired on the client. Requires
  /// DPDP consent. A mobile number can be added later from the profile. Answers
  /// `409 CONFLICT` when the email is already registered.
  ///
  ///
  /// No authentication required.
  Future<SessionResponse> registerWithPassword({
    required RegisterRequest body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'post',
      '/auth/register',
      body: body.toJson(),
      options: options,
    );
    return SessionResponse.fromJson(result as Map<String, dynamic>);
  }

  /// POST /auth/register-doctor
  ///
  /// Practitioner self-registration; stays pending until an admin verifies
  ///
  /// Creates a doctor user and a `pending` profile. Does **not** issue a session —
  /// Telemedicine Practice Guidelines require a verified AYUSH number before the
  /// account can consult, so sign-in stays `403 FORBIDDEN` until an admin verifies.
  /// Duplicate email, phone, or registration number answers `409 CONFLICT`.
  ///
  ///
  /// No authentication required.
  Future<RegisterDoctorResponse> registerDoctor({
    required RegisterDoctorRequest body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'post',
      '/auth/register-doctor',
      body: body.toJson(),
      options: options,
    );
    return RegisterDoctorResponse.fromJson(result as Map<String, dynamic>);
  }

  /// POST /auth/otp/start
  ///
  /// Rate-limit gate, called before asking Firebase for an OTP
  ///
  /// Firebase sends the SMS, not us, so the only place a per-phone limit can live is
  /// in front of the request. The client calls this first and only proceeds to
  /// Firebase when it answers 200.
  ///
  /// Answers `429 RATE_LIMITED` with `retryAfterSeconds` once the window is spent.
  /// Treat a client that skips this call as hostile — `/auth/session` counts failed
  /// exchanges against the same window.
  ///
  ///
  /// No authentication required.
  Future<StartOtpResponse> startOtp({
    required StartOtpRequest body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'post',
      '/auth/otp/start',
      body: body.toJson(),
      options: options,
    );
    return StartOtpResponse.fromJson(result as Map<String, dynamic>);
  }

  /// POST /auth/refresh
  ///
  /// Rotate a refresh token for a new pair
  ///
  /// No authentication required.
  Future<SessionResponse> refreshSession({
    required RefreshRequest body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'post',
      '/auth/refresh',
      body: body.toJson(),
      options: options,
    );
    return SessionResponse.fromJson(result as Map<String, dynamic>);
  }

  /// POST /auth/logout
  ///
  /// Revoke the refresh token and clear the device token
  Future<Acknowledgement> logout({
    LogoutRequest? body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'post',
      '/auth/logout',
      body: body == null ? null : body.toJson(),
      options: options,
    );
    return Acknowledgement.fromJson(result as Map<String, dynamic>);
  }

  /// GET /auth/me
  ///
  /// Current user plus the role-specific profile
  Future<CurrentUser> getCurrentUser({
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/auth/me',
      options: options,
    );
    return CurrentUser.fromJson(result as Map<String, dynamic>);
  }

  /// GET /public/doctors
  ///
  /// Doctor search
  ///
  /// Server-rendered by Next.js. Returns the effective presence status, which is
  /// computed per request and never stored (docs/data-model.md).
  ///
  ///
  /// No authentication required.
  Future<DoctorList> listPublicDoctors({
    int? page,
    int? limit,
    String? specialisation,
    String? language,
    String? city,
    String? state,
    int? minFee,
    int? maxFee,
    bool? availableNow,
    DoctorSort? sort,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/public/doctors',
      query: <String, dynamic>{
        "page": page,
        "limit": limit,
        "specialisation": specialisation,
        "language": language,
        "city": city,
        "state": state,
        "minFee": minFee,
        "maxFee": maxFee,
        "availableNow": availableNow,
        "sort": sort?.wire,
      },
      options: options,
    );
    return DoctorList.fromJson(result as Map<String, dynamic>);
  }

  /// GET /public/doctors/{doctorId}
  ///
  /// Public doctor profile
  ///
  /// The AYUSH registration number is part of this payload and must be visible to
  /// the patient before the call (Telemedicine Practice Guidelines 2020).
  ///
  ///
  /// No authentication required.
  Future<PublicDoctorDetail> getPublicDoctor({
    required ObjectId doctorId,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/public/doctors/${Uri.encodeComponent(doctorId.toString())}',
      options: options,
    );
    return PublicDoctorDetail.fromJson(result as Map<String, dynamic>);
  }

  /// GET /public/products
  ///
  /// Catalogue listing
  ///
  /// No authentication required.
  Future<ProductList> listPublicProducts({
    int? page,
    int? limit,
    ProductCategory? category,
    String? subcategory,
    String? brand,
    String? q,
    int? minPrice,
    int? maxPrice,
    ProductSort? sort,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/public/products',
      query: <String, dynamic>{
        "page": page,
        "limit": limit,
        "category": category?.wire,
        "subcategory": subcategory,
        "brand": brand,
        "q": q,
        "minPrice": minPrice,
        "maxPrice": maxPrice,
        "sort": sort?.wire,
      },
      options: options,
    );
    return ProductList.fromJson(result as Map<String, dynamic>);
  }

  /// GET /public/products/{slug}
  ///
  /// Product detail page
  ///
  /// No authentication required.
  Future<Product> getPublicProduct({
    required String slug,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/public/products/${Uri.encodeComponent(slug.toString())}',
      options: options,
    );
    return Product.fromJson(result as Map<String, dynamic>);
  }

  /// GET /public/brands
  ///
  /// Brand facets for the filter UI
  ///
  /// No authentication required.
  Future<FacetList> listBrands({
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/public/brands',
      options: options,
    );
    return FacetList.fromJson(result as Map<String, dynamic>);
  }

  /// GET /public/categories
  ///
  /// Category facets for the filter UI
  ///
  /// No authentication required.
  Future<FacetList> listCategories({
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/public/categories',
      options: options,
    );
    return FacetList.fromJson(result as Map<String, dynamic>);
  }

  /// GET /public/landing-content
  ///
  /// Admin-configured landing sections and live banners
  ///
  /// The banners returned are the ones live **right now** — active, started, and not
  /// expired — evaluated in the query rather than against a stored flag, so an
  /// expired sale cannot linger between sweeps. Ordered by priority.
  ///
  /// Sections carry only what an admin has overridden; a null field means the page
  /// should use its built-in copy from the message files.
  ///
  ///
  /// No authentication required.
  Future<LandingContent> getLandingContent({
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/public/landing-content',
      options: options,
    );
    return LandingContent.fromJson(result as Map<String, dynamic>);
  }

  /// GET /public/settings
  ///
  /// Support contacts and delivery thresholds
  ///
  /// These stop being hardcoded per page the way they are in v1. Both clients read
  /// them from here.
  ///
  ///
  /// No authentication required.
  Future<PublicSettings> getPublicSettings({
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/public/settings',
      options: options,
    );
    return PublicSettings.fromJson(result as Map<String, dynamic>);
  }

  /// GET /me/profile
  Future<User> getMyProfile({
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/me/profile',
      options: options,
    );
    return User.fromJson(result as Map<String, dynamic>);
  }

  /// PATCH /me/profile
  Future<User> updateMyProfile({
    required UpdateProfileRequest body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'patch',
      '/me/profile',
      body: body.toJson(),
      options: options,
    );
    return User.fromJson(result as Map<String, dynamic>);
  }

  /// POST /me/profile/complete-onboarding
  ///
  /// Mark first-time profile setup as done without changing fields
  ///
  /// Called when a new user skips the optional profile step. Idempotent — a user
  /// who has already completed onboarding gets their current profile back.
  Future<User> completeProfileOnboarding({
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'post',
      '/me/profile/complete-onboarding',
      options: options,
    );
    return User.fromJson(result as Map<String, dynamic>);
  }

  /// GET /me/addresses
  Future<AddressList> listMyAddresses({
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/me/addresses',
      options: options,
    );
    return AddressList.fromJson(result as Map<String, dynamic>);
  }

  /// POST /me/addresses
  Future<Address> createMyAddress({
    required AddressInput body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'post',
      '/me/addresses',
      body: body.toJson(),
      options: options,
    );
    return Address.fromJson(result as Map<String, dynamic>);
  }

  /// PATCH /me/addresses/{addressId}
  Future<Address> updateMyAddress({
    required ObjectId addressId,
    required AddressInput body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'patch',
      '/me/addresses/${Uri.encodeComponent(addressId.toString())}',
      body: body.toJson(),
      options: options,
    );
    return Address.fromJson(result as Map<String, dynamic>);
  }

  /// DELETE /me/addresses/{addressId}
  Future<Acknowledgement> deleteMyAddress({
    required ObjectId addressId,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'delete',
      '/me/addresses/${Uri.encodeComponent(addressId.toString())}',
      options: options,
    );
    return Acknowledgement.fromJson(result as Map<String, dynamic>);
  }

  /// GET /me/consultations
  Future<ConsultationList> listMyConsultations({
    int? page,
    int? limit,
    ConsultationStatus? status,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/me/consultations',
      query: <String, dynamic>{
        "page": page,
        "limit": limit,
        "status": status?.wire,
      },
      options: options,
    );
    return ConsultationList.fromJson(result as Map<String, dynamic>);
  }

  /// GET /me/prescriptions
  Future<PrescriptionList> listMyPrescriptions({
    int? page,
    int? limit,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/me/prescriptions',
      query: <String, dynamic>{
        "page": page,
        "limit": limit,
      },
      options: options,
    );
    return PrescriptionList.fromJson(result as Map<String, dynamic>);
  }

  /// GET /me/orders
  Future<OrderList> listMyOrders({
    int? page,
    int? limit,
    OrderStatus? status,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/me/orders',
      query: <String, dynamic>{
        "page": page,
        "limit": limit,
        "status": status?.wire,
      },
      options: options,
    );
    return OrderList.fromJson(result as Map<String, dynamic>);
  }

  /// GET /me/reports
  Future<MedicalReportList> listMyReports({
    int? page,
    int? limit,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/me/reports',
      query: <String, dynamic>{
        "page": page,
        "limit": limit,
      },
      options: options,
    );
    return MedicalReportList.fromJson(result as Map<String, dynamic>);
  }

  /// POST /me/reports
  ///
  /// Record a report whose bytes have already been uploaded
  ///
  /// The second half of the upload. `POST /uploads/sign` returns an `objectKey` and
  /// a URL to PUT the bytes to; this turns that object into a record.
  ///
  /// The server **reads the stored object back and sniffs its real type from its own
  /// first bytes** rather than trusting the file name or the content type the
  /// uploader declared — both are chosen by the client, and the signed PUT only
  /// pinned what was claimed. It also re-reads the size from storage.
  ///
  /// At most 5 reports may be attached to one consultation.
  Future<MedicalReport> registerReport({
    required RegisterReportRequest body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'post',
      '/me/reports',
      body: body.toJson(),
      options: options,
    );
    return MedicalReport.fromJson(result as Map<String, dynamic>);
  }

  /// GET /me/follow-up-plans
  ///
  /// Active plans, remaining free calls and expiry
  Future<FollowUpPlanList> listMyFollowUpPlans({
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/me/follow-up-plans',
      options: options,
    );
    return FollowUpPlanList.fromJson(result as Map<String, dynamic>);
  }

  /// GET /me/notifications
  ///
  /// The REST equivalent of the `notification:new` socket event.
  Future<NotificationList> listMyNotifications({
    int? page,
    int? limit,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/me/notifications',
      query: <String, dynamic>{
        "page": page,
        "limit": limit,
      },
      options: options,
    );
    return NotificationList.fromJson(result as Map<String, dynamic>);
  }

  /// POST /me/notifications/read
  ///
  /// Mark one notification read, or all of them
  ///
  /// Scoped to the caller, so there is no id belonging to somebody else that could
  /// be marked. Omitting `notificationId` clears the whole unread badge.
  Future<CountResponse> markNotificationsRead({
    MarkReadRequest? body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'post',
      '/me/notifications/read',
      body: body == null ? null : body.toJson(),
      options: options,
    );
    return CountResponse.fromJson(result as Map<String, dynamic>);
  }

  /// GET /me/notification-preferences
  ///
  /// Which notification types go to which channels
  Future<NotificationPreferences> getNotificationPreferences({
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/me/notification-preferences',
      options: options,
    );
    return NotificationPreferences.fromJson(result as Map<String, dynamic>);
  }

  /// PUT /me/notification-preferences
  ///
  /// Choose the channels for one notification type
  ///
  /// **Transactional types cannot be disabled** and answer 422 — a payment, a
  /// refund, a consultation ring or a delivery is not something a patient can be
  /// left uninformed about. Refused rather than silently ignored: a preference that
  /// appears to save and does nothing is worse than one that is refused.
  Future<NotificationPreferences> setNotificationPreference({
    required NotificationPreferenceInput body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'put',
      '/me/notification-preferences',
      body: body.toJson(),
      options: options,
    );
    return NotificationPreferences.fromJson(result as Map<String, dynamic>);
  }

  /// POST /me/device-tokens
  ///
  /// Register an FCM token
  ///
  /// Required for backgrounded call ringing — a backgrounded Flutter app holds no
  /// socket, so the ring is fanned out over FCM in parallel (spec 6.1).
  Future<Acknowledgement> registerDeviceToken({
    required DeviceTokenInput body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'post',
      '/me/device-tokens',
      body: body.toJson(),
      options: options,
    );
    return Acknowledgement.fromJson(result as Map<String, dynamic>);
  }

  /// GET /me/medicine-reminders
  ///
  /// The caller's medicine reminders
  Future<MedicineReminderList> listMyMedicineReminders({
    int? page,
    int? limit,
    ReminderStatus? status,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/me/medicine-reminders',
      query: <String, dynamic>{
        "page": page,
        "limit": limit,
        "status": status?.wire,
      },
      options: options,
    );
    return MedicineReminderList.fromJson(result as Map<String, dynamic>);
  }

  /// POST /me/medicine-reminders
  ///
  /// Create a reminder
  ///
  /// A reminder either points at one medicine on one of the caller's prescriptions
  /// (`prescriptionId` + `medicineIndex`, both or neither) or stands alone with a
  /// name the patient typed.
  ///
  /// Creating a second reminder for a `(prescriptionId, medicineIndex)` that already
  /// has one answers **200 with the existing reminder** rather than an error — the
  /// right answer to a second tap is the thing that already exists. Answers 422
  /// `REMINDER_LIMIT_REACHED` past 20 active reminders, with `details.limit` and
  /// `details.active`.
  Future<MedicineReminder> createMedicineReminder({
    required CreateMedicineReminderRequest body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'post',
      '/me/medicine-reminders',
      body: body.toJson(),
      options: options,
    );
    return MedicineReminder.fromJson(result as Map<String, dynamic>);
  }

  /// GET /me/medicine-reminders/{reminderId}
  ///
  /// Answers 404 — never 403 — for a reminder belonging to somebody else, so an id
  /// the caller may not see is indistinguishable from one that does not exist.
  Future<MedicineReminder> getMedicineReminder({
    required ObjectId reminderId,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/me/medicine-reminders/${Uri.encodeComponent(reminderId.toString())}',
      options: options,
    );
    return MedicineReminder.fromJson(result as Map<String, dynamic>);
  }

  /// PATCH /me/medicine-reminders/{reminderId}
  ///
  /// Change the schedule
  ///
  /// Only the schedule is patchable. `source`, `snapshot` and `prescriptionId` are
  /// absent from the body schema, so what a reminder *is* cannot be rewritten into
  /// something else.
  Future<MedicineReminder> updateMedicineReminder({
    required ObjectId reminderId,
    required MedicineReminderInput body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'patch',
      '/me/medicine-reminders/${Uri.encodeComponent(reminderId.toString())}',
      body: body.toJson(),
      options: options,
    );
    return MedicineReminder.fromJson(result as Map<String, dynamic>);
  }

  /// POST /me/medicine-reminders/{reminderId}/pause
  ///
  /// Stops the alerts without ending the course. Answers 409 `INVALID_TRANSITION`
  /// from a terminal status, naming the allowed moves in `details.allowed`.
  Future<MedicineReminder> pauseMedicineReminder({
    required ObjectId reminderId,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'post',
      '/me/medicine-reminders/${Uri.encodeComponent(reminderId.toString())}/pause',
      options: options,
    );
    return MedicineReminder.fromJson(result as Map<String, dynamic>);
  }

  /// POST /me/medicine-reminders/{reminderId}/resume
  ///
  /// Resumes from now. Doses that fell due while paused are **not** back-filled —
  /// being reminded about a dose whose moment has passed is noise, not a reminder.
  Future<MedicineReminder> resumeMedicineReminder({
    required ObjectId reminderId,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'post',
      '/me/medicine-reminders/${Uri.encodeComponent(reminderId.toString())}/resume',
      options: options,
    );
    return MedicineReminder.fromJson(result as Map<String, dynamic>);
  }

  /// POST /me/medicine-reminders/{reminderId}/stop
  ///
  /// End a reminder for good
  ///
  /// There is deliberately no `DELETE`. Dose history is anchored to the reminder that
  /// produced it, so deleting one would silently rewrite an adherence figure that has
  /// already been shown. `cancelled` is terminal and honest.
  Future<MedicineReminder> stopMedicineReminder({
    required ObjectId reminderId,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'post',
      '/me/medicine-reminders/${Uri.encodeComponent(reminderId.toString())}/stop',
      options: options,
    );
    return MedicineReminder.fromJson(result as Map<String, dynamic>);
  }

  /// GET /me/doses
  ///
  /// Doses due, taken, skipped and missed
  Future<DoseLogList> listMyDoses({
    int? page,
    int? limit,
    String? from,
    String? to,
    DoseStatus? status,
    ObjectId? reminderId,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/me/doses',
      query: <String, dynamic>{
        "page": page,
        "limit": limit,
        "from": from,
        "to": to,
        "status": status?.wire,
        "reminderId": reminderId,
      },
      options: options,
    );
    return DoseLogList.fromJson(result as Map<String, dynamic>);
  }

  /// POST /me/doses/{doseId}/log
  ///
  /// Record a dose as taken or skipped
  ///
  /// The body enum is `DoseLogAction`, which is narrower than `DoseStatus` — a client
  /// can never assert `missed` or reset a dose to `pending`.
  ///
  /// `missed` may still be corrected to `taken` or `skipped`: somebody who took their
  /// medicine and did not reach for their phone should not be scored as if they had
  /// not. `taken` and `skipped` are terminal, and logging the same value twice returns
  /// the row unchanged rather than answering 409 — a retried tap on a flaky connection
  /// must not look like a failure.
  Future<DoseLog> logDose({
    required ObjectId doseId,
    required LogDoseRequest body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'post',
      '/me/doses/${Uri.encodeComponent(doseId.toString())}/log',
      body: body.toJson(),
      options: options,
    );
    return DoseLog.fromJson(result as Map<String, dynamic>);
  }

  /// GET /me/adherence
  ///
  /// How much of the course was actually taken
  ///
  /// Computed on read from the dose log, never stored — dose rows stay correctable, so
  /// a stored total would need invalidating on every write and would become a second
  /// home for a derived fact.
  ///
  /// The window defaults to the last 30 days and is capped at 90.
  Future<AdherenceSummary> getMyAdherence({
    String? from,
    String? to,
    ObjectId? reminderId,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/me/adherence',
      query: <String, dynamic>{
        "from": from,
        "to": to,
        "reminderId": reminderId,
      },
      options: options,
    );
    return AdherenceSummary.fromJson(result as Map<String, dynamic>);
  }

  /// GET /me/data-export
  ///
  /// Everything held about the caller, as one JSON document
  ///
  /// DPDP Act 2023, the right of access. Assembled live rather than queued, because
  /// a request that arrives by email days later is one nobody trusts came from us.
  ///
  /// Report and prescription **files** are listed by name and date with a
  /// short-lived download URL each — the bytes are not inlined, which would make
  /// the response tens of megabytes and put medical images in a log-adjacent path.
  ///
  /// Rate limited hard: the query touches every collection the caller appears in.
  Future<DataExport> exportMyData({
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/me/data-export',
      options: options,
    );
    return DataExport.fromJson(result as Map<String, dynamic>);
  }

  /// GET /me/deletion-request
  ///
  /// The caller's open erasure request, if there is one
  Future<DeletionRequestEnvelope> getMyDeletionRequest({
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/me/deletion-request',
      options: options,
    );
    return DeletionRequestEnvelope.fromJson(result as Map<String, dynamic>);
  }

  /// POST /me/deletion-request
  ///
  /// Ask for the account to be erased
  ///
  /// Records the request; it does not erase immediately. **Some of this data cannot
  /// lawfully be deleted on request** — the Telemedicine Practice Guidelines 2020
  /// require a doctor to keep consultation and prescription records, and pharmacy
  /// sale records against a prescription are retained under the Drugs and Cosmetics
  /// Rules. What happens instead is described in `docs/data-retention.md` and
  /// summarised in `retentionNotice` on the response: identity and contact details
  /// are erased, and the clinical and transaction records that must be kept are
  /// detached from them.
  ///
  /// Refused while a consultation is live or an order is in flight — erasing a
  /// patient mid-consultation would strand the doctor.
  Future<DeletionRequest> requestMyDeletion({
    required DeletionRequestInput body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'post',
      '/me/deletion-request',
      body: body.toJson(),
      options: options,
    );
    return DeletionRequest.fromJson(result as Map<String, dynamic>);
  }

  /// DELETE /me/deletion-request
  ///
  /// Withdraw an erasure request before it is actioned
  Future<Acknowledgement> cancelMyDeletionRequest({
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'delete',
      '/me/deletion-request',
      options: options,
    );
    return Acknowledgement.fromJson(result as Map<String, dynamic>);
  }

  /// GET /admin/deletion-requests
  ///
  /// Erasure requests awaiting action
  Future<DeletionRequestList> listDeletionRequests({
    int? page,
    int? limit,
    DeletionRequestStatus? status,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/admin/deletion-requests',
      query: <String, dynamic>{
        "page": page,
        "limit": limit,
        "status": status?.wire,
      },
      options: options,
    );
    return DeletionRequestList.fromJson(result as Map<String, dynamic>);
  }

  /// POST /admin/deletion-requests/{requestId}/action
  ///
  /// Carry out or refuse an erasure request
  ///
  /// `complete` runs the erasure in one transaction: identity and contact fields are
  /// overwritten, addresses and device tokens are removed, and the clinical and
  /// order records that must be retained keep their patient reference but lose the
  /// person behind it. `reject` requires a reason, which the patient sees.
  ///
  /// Audited with before and after state like every other admin action.
  Future<DeletionRequest> actionDeletionRequest({
    required ObjectId requestId,
    required DeletionActionInput body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'post',
      '/admin/deletion-requests/${Uri.encodeComponent(requestId.toString())}/action',
      body: body.toJson(),
      options: options,
    );
    return DeletionRequest.fromJson(result as Map<String, dynamic>);
  }

  /// POST /uploads/sign
  ///
  /// A short-lived signed URL for a direct browser-to-R2 upload
  ///
  /// Files never pass through the API. The client PUTs straight to the returned URL
  /// and then sends `objectKey` back on whichever record it belongs to — a medical
  /// report, a scanned prescription, a product image.
  ///
  /// The server, not the client, chooses `objectKey`, so a caller cannot write
  /// outside its own prefix or overwrite somebody else's report. MIME type and size
  /// are checked against a per-purpose allowlist before the URL is issued; a signed
  /// URL for `application/pdf` will not accept an executable.
  Future<SignedUpload> signUpload({
    required SignUploadRequest body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'post',
      '/uploads/sign',
      body: body.toJson(),
      options: options,
    );
    return SignedUpload.fromJson(result as Map<String, dynamic>);
  }

  /// POST /uploads/sign-application
  ///
  /// Signed upload for a practitioner applying before they have an account
  ///
  /// Unauthenticated. Only `doctor_application_photo` and `doctor_application_document`
  /// are accepted. Keys land under `doctor-applications/photos|documents/{guestId}/…`
  /// (or the client may prefer Cloudinary folders `dheergayush/doctor-photos` and
  /// `dheergayush/doctor-documents` via the web app). Rate-limited per IP.
  ///
  ///
  /// No authentication required.
  Future<SignedUpload> signApplicationUpload({
    required SignApplicationUploadRequest body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'post',
      '/uploads/sign-application',
      body: body.toJson(),
      options: options,
    );
    return SignedUpload.fromJson(result as Map<String, dynamic>);
  }

  /// POST /consultations/eligibility
  ///
  /// Can this patient book this doctor for free?
  ///
  /// Call this **before** showing the payment screen.
  Future<EligibilityResponse> checkConsultationEligibility({
    required EligibilityRequest body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'post',
      '/consultations/eligibility',
      body: body.toJson(),
      options: options,
    );
    return EligibilityResponse.fromJson(result as Map<String, dynamic>);
  }

  /// POST /consultations
  ///
  /// Create a consultation
  ///
  /// Created in `created` or `awaiting_payment`. A free follow-up decrements
  /// `usedFreeCalls` inside the same transaction (spec P6) — never optimistically
  /// from the client.
  Future<Consultation> createConsultation({
    required CreateConsultationRequest body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'post',
      '/consultations',
      body: body.toJson(),
      options: options,
    );
    return Consultation.fromJson(result as Map<String, dynamic>);
  }

  /// GET /consultations/{consultationId}
  ///
  /// Full consultation state
  ///
  /// This is the polling fallback for socket loss. Every screen must be correct if
  /// all sockets are silently dropped (spec P3).
  Future<Consultation> getConsultation({
    required ObjectId consultationId,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/consultations/${Uri.encodeComponent(consultationId.toString())}',
      options: options,
    );
    return Consultation.fromJson(result as Map<String, dynamic>);
  }

  /// POST /consultations/{consultationId}/ring
  ///
  /// Start ringing the doctor
  ///
  /// Fired by the server after payment capture, not by the client. Fans out the
  /// Socket.io event and the high-priority FCM data message in parallel and
  /// schedules the CONSULTATION_TIMEOUT_MS timeout job.
  Future<Consultation> ringConsultation({
    required ObjectId consultationId,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'post',
      '/consultations/${Uri.encodeComponent(consultationId.toString())}/ring',
      options: options,
    );
    return Consultation.fromJson(result as Map<String, dynamic>);
  }

  /// POST /consultations/{consultationId}/accept
  ///
  /// Doctor accepts the call
  ///
  /// Idempotent (spec P4). The database transition is the accept; the socket event
  /// is only a hint that the ring happened. Answers `409 ALREADY_TIMED_OUT` if the
  /// timeout job won the race, `409 ALREADY_ACCEPTED` on a duplicate accept from a
  /// different session.
  Future<Consultation> acceptConsultation({
    required ObjectId consultationId,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'post',
      '/consultations/${Uri.encodeComponent(consultationId.toString())}/accept',
      options: options,
    );
    return Consultation.fromJson(result as Map<String, dynamic>);
  }

  /// POST /consultations/{consultationId}/reject
  ///
  /// Doctor rejects the call
  ///
  /// Triggers a refund for a paid consultation. Free follow-ups are skipped.
  Future<Consultation> rejectConsultation({
    required ObjectId consultationId,
    RejectConsultationRequest? body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'post',
      '/consultations/${Uri.encodeComponent(consultationId.toString())}/reject',
      body: body == null ? null : body.toJson(),
      options: options,
    );
    return Consultation.fromJson(result as Map<String, dynamic>);
  }

  /// POST /consultations/{consultationId}/cancel
  ///
  /// Patient cancels
  ///
  /// Only permitted before `in_call`.
  Future<Consultation> cancelConsultation({
    required ObjectId consultationId,
    CancelConsultationRequest? body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'post',
      '/consultations/${Uri.encodeComponent(consultationId.toString())}/cancel',
      body: body == null ? null : body.toJson(),
      options: options,
    );
    return Consultation.fromJson(result as Map<String, dynamic>);
  }

  /// POST /consultations/{consultationId}/join
  ///
  /// Issue an Agora token for this consultation
  ///
  /// Rejected unless the status is `accepted` or `in_call`. `uid` is derived by the
  /// shared `agoraUid` function so both participants land in the same room — a
  /// mismatch is silent and looks like "the other person never joined".
  Future<JoinResponse> joinConsultation({
    required ObjectId consultationId,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'post',
      '/consultations/${Uri.encodeComponent(consultationId.toString())}/join',
      options: options,
    );
    return JoinResponse.fromJson(result as Map<String, dynamic>);
  }

  /// POST /consultations/{consultationId}/heartbeat
  ///
  /// Keep the call alive
  Future<Consultation> heartbeatConsultation({
    required ObjectId consultationId,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'post',
      '/consultations/${Uri.encodeComponent(consultationId.toString())}/heartbeat',
      options: options,
    );
    return Consultation.fromJson(result as Map<String, dynamic>);
  }

  /// POST /consultations/{consultationId}/leave
  ///
  /// Record a participant leaving
  ///
  /// Does not end the consultation — a dropped network is not a completed call.
  Future<Consultation> leaveConsultation({
    required ObjectId consultationId,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'post',
      '/consultations/${Uri.encodeComponent(consultationId.toString())}/leave',
      options: options,
    );
    return Consultation.fromJson(result as Map<String, dynamic>);
  }

  /// POST /consultations/{consultationId}/complete
  ///
  /// Doctor ends the consultation
  ///
  /// Grants the follow-up plan in the same transaction (spec P6).
  Future<Consultation> completeConsultation({
    required ObjectId consultationId,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'post',
      '/consultations/${Uri.encodeComponent(consultationId.toString())}/complete',
      options: options,
    );
    return Consultation.fromJson(result as Map<String, dynamic>);
  }

  /// POST /consultations/{consultationId}/report-failure
  ///
  /// Report a video failure
  ///
  /// Moves to `failed` and queues refund evaluation. Idempotent.
  Future<Consultation> reportConsultationFailure({
    required ObjectId consultationId,
    required ReportFailureRequest body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'post',
      '/consultations/${Uri.encodeComponent(consultationId.toString())}/report-failure',
      body: body.toJson(),
      options: options,
    );
    return Consultation.fromJson(result as Map<String, dynamic>);
  }

  /// POST /consultations/{consultationId}/review
  ///
  /// Review a completed consultation
  ///
  /// Only creatable when the consultation status is `completed`. One per consultation.
  Future<Review> createReview({
    required ObjectId consultationId,
    required CreateReviewRequest body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'post',
      '/consultations/${Uri.encodeComponent(consultationId.toString())}/review',
      body: body.toJson(),
      options: options,
    );
    return Review.fromJson(result as Map<String, dynamic>);
  }

  /// GET /doctors/me/consultations/ringing
  ///
  /// Pending rings for the calling doctor
  ///
  /// Dashboard-load recovery: a doctor who missed the socket event sees the pending
  /// ring here. This is the REST equivalent of `consultation:ring` (spec P3).
  Future<ConsultationList> listRingingConsultations({
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/doctors/me/consultations/ringing',
      options: options,
    );
    return ConsultationList.fromJson(result as Map<String, dynamic>);
  }

  /// POST /doctors/me/end-active-calls
  ///
  /// Force-end the calling doctor's stuck calls
  Future<CountResponse> endActiveCalls({
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'post',
      '/doctors/me/end-active-calls',
      options: options,
    );
    return CountResponse.fromJson(result as Map<String, dynamic>);
  }

  /// GET /consultations/{consultationId}/patient-context
  ///
  /// The patient's clinical history, for the practitioner in the call
  ///
  /// Everything a Vaidya needs about the person in front of them, without leaving the
  /// consultation screen: demographics, past consultations and diagnoses **including
  /// those written by other practitioners**, past prescriptions, and uploaded reports.
  ///
  /// Cross-doctor history is attributed to the practitioner who wrote it, and **every
  /// read writes an audit row**. That pairing is what makes it defensible: a Vaidya
  /// needs to know what a colleague prescribed last month, and the platform needs to
  /// be able to say afterwards who looked and when.
  ///
  /// Deliberately absent: medicine reminders and the dose log. Those are the
  /// patient's own record about themselves and have no doctor-facing route anywhere.
  Future<PatientContext> getConsultationPatientContext({
    required ObjectId consultationId,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/consultations/${Uri.encodeComponent(consultationId.toString())}/patient-context',
      options: options,
    );
    return PatientContext.fromJson(result as Map<String, dynamic>);
  }

  /// GET /consultations/{consultationId}/notes
  Future<ConsultationNotes> getConsultationNotes({
    required ObjectId consultationId,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/consultations/${Uri.encodeComponent(consultationId.toString())}/notes',
      options: options,
    );
    return ConsultationNotes.fromJson(result as Map<String, dynamic>);
  }

  /// PUT /consultations/{consultationId}/notes
  Future<ConsultationNotes> saveConsultationNotes({
    required ObjectId consultationId,
    required ConsultationNotesInput body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'put',
      '/consultations/${Uri.encodeComponent(consultationId.toString())}/notes',
      body: body.toJson(),
      options: options,
    );
    return ConsultationNotes.fromJson(result as Map<String, dynamic>);
  }

  /// GET /consultations/{consultationId}/reports
  ///
  /// Reports the patient attached to this consultation
  ///
  /// A doctor can read only reports attached to a consultation they are a party to.
  /// Enforced in the service, plus short-TTL signed URLs.
  Future<MedicalReportList> listConsultationReports({
    required ObjectId consultationId,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/consultations/${Uri.encodeComponent(consultationId.toString())}/reports',
      options: options,
    );
    return MedicalReportList.fromJson(result as Map<String, dynamic>);
  }

  /// GET /reports/{reportId}
  ///
  /// One medical report, with a freshly signed URL
  ///
  /// `fileUrl` is minted per request and lives two minutes, so this is called when a
  /// document is opened rather than when a list is rendered. A URL that outlives the
  /// authorisation check is a capability anybody who saw it once keeps.
  ///
  /// Answers 404 — never 403 — to a caller who may not read it, so the endpoint
  /// cannot be used to discover which report ids exist.
  Future<MedicalReport> getReport({
    required ObjectId reportId,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/reports/${Uri.encodeComponent(reportId.toString())}',
      options: options,
    );
    return MedicalReport.fromJson(result as Map<String, dynamic>);
  }

  /// GET /patients/{patientId}/diagnosis-history
  ///
  /// Past diagnoses for a patient
  ///
  /// The caller must share at least one consultation with the patient.
  Future<DiagnosisHistoryList> getPatientDiagnosisHistory({
    required ObjectId patientId,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/patients/${Uri.encodeComponent(patientId.toString())}/diagnosis-history',
      options: options,
    );
    return DiagnosisHistoryList.fromJson(result as Map<String, dynamic>);
  }

  /// GET /consultations/{consultationId}/prescriptions
  ///
  /// Prescriptions issued from this consultation
  ///
  /// Oldest first, and **superseded ones are included**. A correction does not delete
  /// what it replaces — a pharmacist may be holding a printout of the earlier one,
  /// and a record that quietly disappears cannot be reconciled with paper.
  Future<PrescriptionList> listConsultationPrescriptions({
    required ObjectId consultationId,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/consultations/${Uri.encodeComponent(consultationId.toString())}/prescriptions',
      options: options,
    );
    return PrescriptionList.fromJson(result as Map<String, dynamic>);
  }

  /// POST /consultations/{consultationId}/prescriptions
  ///
  /// Issue a digital prescription
  ///
  /// Immutable once issued — a correction creates a new prescription whose
  /// `supersedesId` points at the old one. The snapshot carries the Vaidya's name,
  /// qualifications and registration number (Telemedicine Practice Guidelines 2020).
  Future<Prescription> createPrescription({
    required ObjectId consultationId,
    required CreatePrescriptionRequest body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'post',
      '/consultations/${Uri.encodeComponent(consultationId.toString())}/prescriptions',
      body: body.toJson(),
      options: options,
    );
    return Prescription.fromJson(result as Map<String, dynamic>);
  }

  /// POST /consultations/{consultationId}/prescriptions/upload
  ///
  /// Attach a scanned prescription
  Future<Prescription> uploadPrescription({
    required ObjectId consultationId,
    required UploadPrescriptionRequest body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'post',
      '/consultations/${Uri.encodeComponent(consultationId.toString())}/prescriptions/upload',
      body: body.toJson(),
      options: options,
    );
    return Prescription.fromJson(result as Map<String, dynamic>);
  }

  /// GET /prescriptions/{prescriptionId}
  Future<Prescription> getPrescription({
    required ObjectId prescriptionId,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/prescriptions/${Uri.encodeComponent(prescriptionId.toString())}',
      options: options,
    );
    return Prescription.fromJson(result as Map<String, dynamic>);
  }

  /// GET /prescriptions/{prescriptionId}/pdf
  ///
  /// Short-lived signed URL for the prescription PDF
  Future<SignedUrl> getPrescriptionPdf({
    required ObjectId prescriptionId,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/prescriptions/${Uri.encodeComponent(prescriptionId.toString())}/pdf',
      options: options,
    );
    return SignedUrl.fromJson(result as Map<String, dynamic>);
  }

  /// GET /prescriptions/{prescriptionId}/purchasable
  ///
  /// Prescribed medicines priced against today's catalogue
  ///
  /// Joins the prescription's medicines to the live catalogue so the patient sees
  /// price, stock and availability beside what their Vaidya wrote. Medicines we do
  /// not sell are returned marked unavailable rather than dropped — the buy screen
  /// must not disagree with the document.
  ///
  /// Read-only. Adding to the basket is `POST /cart/items` or
  /// `POST /prescriptions/{id}/to-cart`; nothing here touches the cart.
  Future<PurchasablePrescription> getPurchasablePrescription({
    required ObjectId prescriptionId,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/prescriptions/${Uri.encodeComponent(prescriptionId.toString())}/purchasable',
      options: options,
    );
    return PurchasablePrescription.fromJson(result as Map<String, dynamic>);
  }

  /// POST /prescriptions/{prescriptionId}/to-cart
  ///
  /// Push catalogue medicines from a prescription into the patient's cart
  Future<Cart> pushPrescriptionToCart({
    required ObjectId prescriptionId,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'post',
      '/prescriptions/${Uri.encodeComponent(prescriptionId.toString())}/to-cart',
      options: options,
    );
    return Cart.fromJson(result as Map<String, dynamic>);
  }

  /// GET /doctors/me/profile
  Future<DoctorProfile> getMyDoctorProfile({
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/doctors/me/profile',
      options: options,
    );
    return DoctorProfile.fromJson(result as Map<String, dynamic>);
  }

  /// PATCH /doctors/me/profile
  ///
  /// A fee change creates a `pendingFeeChange` for admin approval; it does not
  /// apply immediately, so an in-flight booking cannot be repriced under the patient.
  Future<DoctorProfile> updateMyDoctorProfile({
    required UpdateDoctorProfileRequest body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'patch',
      '/doctors/me/profile',
      body: body.toJson(),
      options: options,
    );
    return DoctorProfile.fromJson(result as Map<String, dynamic>);
  }

  /// GET /doctors/me/availability
  Future<DoctorAvailability> getMyAvailability({
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/doctors/me/availability',
      options: options,
    );
    return DoctorAvailability.fromJson(result as Map<String, dynamic>);
  }

  /// PUT /doctors/me/availability
  Future<DoctorAvailability> saveMyAvailability({
    required DoctorAvailabilityInput body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'put',
      '/doctors/me/availability',
      body: body.toJson(),
      options: options,
    );
    return DoctorAvailability.fromJson(result as Map<String, dynamic>);
  }

  /// GET /doctors/me/presence
  ///
  /// The doctor's own effective presence
  ///
  /// The same computed status a patient sees, plus the doctor's own
  /// `manualOverride` and last heartbeat. The dashboard renders from this on the
  /// server, so a doctor who opens it sees their real status immediately rather
  /// than a placeholder that corrects itself once a socket connects.
  ///
  /// This is also the REST equivalent of `presence:update` for the doctor's own
  /// row — a client that missed the event recovers by calling it (spec P3).
  Future<DoctorPresence> getMyPresence({
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/doctors/me/presence',
      options: options,
    );
    return DoctorPresence.fromJson(result as Map<String, dynamic>);
  }

  /// PUT /doctors/me/presence
  ///
  /// Manual presence override
  ///
  /// Sets `manualOverride`. The effective status is computed per request from the
  /// override, the schedule and the last heartbeat — it is never stored.
  Future<DoctorPresence> setMyPresence({
    required PresenceUpdateRequest body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'put',
      '/doctors/me/presence',
      body: body.toJson(),
      options: options,
    );
    return DoctorPresence.fromJson(result as Map<String, dynamic>);
  }

  /// GET /doctors/me/dashboard
  Future<DoctorDashboard> getMyDoctorDashboard({
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/doctors/me/dashboard',
      options: options,
    );
    return DoctorDashboard.fromJson(result as Map<String, dynamic>);
  }

  /// GET /doctors/me/consultations
  Future<ConsultationList> listMyDoctorConsultations({
    int? page,
    int? limit,
    ConsultationStatus? status,
    String? from,
    String? to,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/doctors/me/consultations',
      query: <String, dynamic>{
        "page": page,
        "limit": limit,
        "status": status?.wire,
        "from": from,
        "to": to,
      },
      options: options,
    );
    return ConsultationList.fromJson(result as Map<String, dynamic>);
  }

  /// GET /doctors/me/earnings
  Future<EarningsReport> getMyEarnings({
    String? from,
    String? to,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/doctors/me/earnings',
      query: <String, dynamic>{
        "from": from,
        "to": to,
      },
      options: options,
    );
    return EarningsReport.fromJson(result as Map<String, dynamic>);
  }

  /// GET /doctors/me/payout-details
  ///
  /// The masked form of where consultation fees are sent
  ///
  /// Masked, always. A practitioner sees `method`, the last four characters and the
  /// bank name — enough to recognise which account is on file, and not enough to be
  /// worth stealing from a screenshot. The stored values are encrypted and there is
  /// no endpoint that decrypts them for a practitioner, including this one.
  Future<PayoutDetailsSummary> getMyPayoutDetails({
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/doctors/me/payout-details',
      options: options,
    );
    return PayoutDetailsSummary.fromJson(result as Map<String, dynamic>);
  }

  /// PUT /doctors/me/payout-details
  ///
  /// Replaces what is on file. Not gated by admin approval — where a practitioner is
  /// paid is their own arrangement and is invisible to patients, so a review queue
  /// would add delay to somebody's income without protecting anybody.
  Future<PayoutDetailsSummary> setMyPayoutDetails({
    required PayoutDetailsInput body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'put',
      '/doctors/me/payout-details',
      body: body.toJson(),
      options: options,
    );
    return PayoutDetailsSummary.fromJson(result as Map<String, dynamic>);
  }

  /// GET /doctors/me/profile-changes
  Future<DoctorProfileChangeList> listMyProfileChanges({
    int? page,
    int? limit,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/doctors/me/profile-changes',
      query: <String, dynamic>{
        "page": page,
        "limit": limit,
      },
      options: options,
    );
    return DoctorProfileChangeList.fromJson(result as Map<String, dynamic>);
  }

  /// POST /doctors/me/profile-changes
  ///
  /// Request a change to reviewable profile information
  ///
  /// The approved profile is untouched by this. Patients keep seeing the current
  /// values — the current fee, the current specialisations — until an admin approves,
  /// which is the entire point: a practitioner cannot change what a patient is
  /// choosing them on, or paying, without review.
  ///
  /// One open request per practitioner, enforced by a unique partial index. A second
  /// submission while one is pending answers 409 rather than silently replacing it.
  Future<DoctorProfileChange> submitProfileChange({
    required DoctorProfileChangeFields body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'post',
      '/doctors/me/profile-changes',
      body: body.toJson(),
      options: options,
    );
    return DoctorProfileChange.fromJson(result as Map<String, dynamic>);
  }

  /// GET /doctors/me/patients
  ///
  /// Patients this practitioner has actually treated
  ///
  /// Derived from the practitioner's own consultations — there is no patient id
  /// parameter through which the list could be widened. A booking that was rejected
  /// or timed out does not create a treatment relationship, so only consultations
  /// that reached `in_call` or `completed` count.
  Future<DoctorPatientList> listMyPatients({
    int? page,
    int? limit,
    String? q,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/doctors/me/patients',
      query: <String, dynamic>{
        "page": page,
        "limit": limit,
        "q": q,
      },
      options: options,
    );
    return DoctorPatientList.fromJson(result as Map<String, dynamic>);
  }

  /// GET /doctors/me/patients/{patientId}
  ///
  /// Refused with **404, not 403**, for a patient this practitioner has never
  /// treated — a 403 would confirm the patient exists, turning this into a directory.
  Future<PatientContext> getMyPatientContext({
    required ObjectId patientId,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/doctors/me/patients/${Uri.encodeComponent(patientId.toString())}',
      options: options,
    );
    return PatientContext.fromJson(result as Map<String, dynamic>);
  }

  /// GET /doctors/me/payouts
  ///
  /// The practitioner's own payout history
  ///
  /// Read-only. A practitioner can see what has been paid and what is still pending,
  /// and can change neither — payouts are recorded by the company after an external
  /// transfer, and a doctor marking their own payout paid would be the platform
  /// believing the payee.
  Future<DoctorPayoutList> listMyPayouts({
    int? page,
    int? limit,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/doctors/me/payouts',
      query: <String, dynamic>{
        "page": page,
        "limit": limit,
      },
      options: options,
    );
    return DoctorPayoutList.fromJson(result as Map<String, dynamic>);
  }

  /// GET /doctors/{doctorId}/reviews
  ///
  /// No authentication required.
  Future<ReviewList> listDoctorReviews({
    required ObjectId doctorId,
    int? page,
    int? limit,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/doctors/${Uri.encodeComponent(doctorId.toString())}/reviews',
      query: <String, dynamic>{
        "page": page,
        "limit": limit,
      },
      options: options,
    );
    return ReviewList.fromJson(result as Map<String, dynamic>);
  }

  /// GET /cart
  ///
  /// The caller's cart, priced live
  ///
  /// Prices are never stored on the cart — they are read live from the catalogue so
  /// a stale cart cannot lock in an old price. Flags out-of-stock and
  /// prescription-gated items.
  Future<Cart> getCart({
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/cart',
      options: options,
    );
    return Cart.fromJson(result as Map<String, dynamic>);
  }

  /// POST /cart/items
  Future<Cart> addCartItem({
    required CartItemInput body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'post',
      '/cart/items',
      body: body.toJson(),
      options: options,
    );
    return Cart.fromJson(result as Map<String, dynamic>);
  }

  /// PATCH /cart/items/{productId}
  Future<Cart> updateCartItem({
    required ObjectId productId,
    required CartItemQuantityInput body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'patch',
      '/cart/items/${Uri.encodeComponent(productId.toString())}',
      body: body.toJson(),
      options: options,
    );
    return Cart.fromJson(result as Map<String, dynamic>);
  }

  /// DELETE /cart/items/{productId}
  Future<Cart> removeCartItem({
    required ObjectId productId,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'delete',
      '/cart/items/${Uri.encodeComponent(productId.toString())}',
      options: options,
    );
    return Cart.fromJson(result as Map<String, dynamic>);
  }

  /// POST /checkout/quote
  ///
  /// Price a cart against an address
  ///
  /// No side effects. Never reserves stock and never creates an order.
  Future<CheckoutQuote> quoteCheckout({
    required CheckoutQuoteRequest body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'post',
      '/checkout/quote',
      body: body.toJson(),
      options: options,
    );
    return CheckoutQuote.fromJson(result as Map<String, dynamic>);
  }

  /// POST /checkout/order
  ///
  /// Reserve stock and create the order
  ///
  /// Takes a 10-minute Redis reservation, creates the order in `pending_payment`
  /// and the matching Razorpay order. Stock is decremented in the same transaction
  /// as `pending_payment -> confirmed`, which only the webhook can trigger.
  Future<CheckoutOrderResponse> createCheckoutOrder({
    required CheckoutOrderRequest body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'post',
      '/checkout/order',
      body: body.toJson(),
      options: options,
    );
    return CheckoutOrderResponse.fromJson(result as Map<String, dynamic>);
  }

  /// GET /orders/{orderId}
  ///
  /// The REST equivalent of the `order:status` socket event.
  Future<Order> getOrder({
    required ObjectId orderId,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/orders/${Uri.encodeComponent(orderId.toString())}',
      options: options,
    );
    return Order.fromJson(result as Map<String, dynamic>);
  }

  /// POST /orders/{orderId}/cancel
  ///
  /// Allowed until `packed`. Restores stock.
  Future<Order> cancelOrder({
    required ObjectId orderId,
    CancelOrderRequest? body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'post',
      '/orders/${Uri.encodeComponent(orderId.toString())}/cancel',
      body: body == null ? null : body.toJson(),
      options: options,
    );
    return Order.fromJson(result as Map<String, dynamic>);
  }

  /// GET /orders/{orderId}/invoice
  ///
  /// Short-lived signed URL for the GST invoice
  Future<SignedUrl> getOrderInvoice({
    required ObjectId orderId,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/orders/${Uri.encodeComponent(orderId.toString())}/invoice',
      options: options,
    );
    return SignedUrl.fromJson(result as Map<String, dynamic>);
  }

  /// POST /payments/order
  ///
  /// Create a Razorpay order for the client SDK
  Future<PaymentOrderResponse> createPaymentOrder({
    required CreatePaymentOrderRequest body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'post',
      '/payments/order',
      body: body.toJson(),
      options: options,
    );
    return PaymentOrderResponse.fromJson(result as Map<String, dynamic>);
  }

  /// POST /payments/sandbox/capture
  ///
  /// Confirm a sandbox payment (development only)
  ///
  /// Only available when the API runs the local payment sandbox. Delivers a signed
  /// `payment.captured` webhook internally so localhost development does not require
  /// manually posting to `/webhooks/razorpay`.
  Future<Acknowledgement> simulateSandboxPaymentCapture({
    required SimulateSandboxPaymentCaptureRequest body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'post',
      '/payments/sandbox/capture',
      body: body.toJson(),
      options: options,
    );
    return Acknowledgement.fromJson(result as Map<String, dynamic>);
  }

  /// POST /payments/verify
  ///
  /// Client-side signature check
  ///
  /// **Updates UI state only.** This endpoint never marks anything paid
  /// (CLAUDE.md rule 4) — only the webhook captures a payment. The v1 bug class
  /// this closes: a patient whose browser crashed after paying but before the
  /// success callback still gets their consultation.
  Future<VerifyPaymentResponse> verifyPayment({
    required VerifyPaymentRequest body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'post',
      '/payments/verify',
      body: body.toJson(),
      options: options,
    );
    return VerifyPaymentResponse.fromJson(result as Map<String, dynamic>);
  }

  /// POST /webhooks/razorpay
  ///
  /// The only thing that captures a payment
  ///
  /// Unauthenticated at the JWT layer and HMAC-verified instead. Handles
  /// `payment.captured`, `payment.failed` and `refund.processed`. Idempotent:
  /// a duplicate `payment.captured` for the same payment is a no-op.
  ///
  ///
  /// No authentication required.
  Future<Acknowledgement> handleRazorpayWebhook({
    required String xRazorpaySignature,
    required RazorpayWebhookEvent body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'post',
      '/webhooks/razorpay',
      headers: <String, String>{
        "X-Razorpay-Signature": xRazorpaySignature.toString(),
      },
      body: body.toJson(),
      options: options,
    );
    return Acknowledgement.fromJson(result as Map<String, dynamic>);
  }

  /// GET /admin/dashboard
  Future<AdminDashboard> getAdminDashboard({
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/admin/dashboard',
      options: options,
    );
    return AdminDashboard.fromJson(result as Map<String, dynamic>);
  }

  /// GET /admin/doctors
  Future<DoctorList> adminListDoctors({
    int? page,
    int? limit,
    VerificationStatus? verificationStatus,
    String? q,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/admin/doctors',
      query: <String, dynamic>{
        "page": page,
        "limit": limit,
        "verificationStatus": verificationStatus?.wire,
        "q": q,
      },
      options: options,
    );
    return DoctorList.fromJson(result as Map<String, dynamic>);
  }

  /// POST /admin/doctors
  ///
  /// Doctors are admin-created, never self-registered
  Future<DoctorProfile> adminCreateDoctor({
    required AdminCreateDoctorRequest body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'post',
      '/admin/doctors',
      body: body.toJson(),
      options: options,
    );
    return DoctorProfile.fromJson(result as Map<String, dynamic>);
  }

  /// GET /admin/doctors/{doctorId}
  ///
  /// Everything needed to verify a registration
  ///
  /// Profile, contact, availability, both consent records, and the verification
  /// documents as **short-TTL signed URLs minted for this request**. Nothing here is
  /// reachable from any public or practitioner-facing payload.
  Future<AdminDoctorDetail> adminGetDoctor({
    required ObjectId doctorId,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/admin/doctors/${Uri.encodeComponent(doctorId.toString())}',
      options: options,
    );
    return AdminDoctorDetail.fromJson(result as Map<String, dynamic>);
  }

  /// PATCH /admin/doctors/{doctorId}
  ///
  /// Verification and suspension. Every mutation is audited (spec P7).
  Future<DoctorProfile> adminUpdateDoctor({
    required ObjectId doctorId,
    required AdminUpdateDoctorRequest body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'patch',
      '/admin/doctors/${Uri.encodeComponent(doctorId.toString())}',
      body: body.toJson(),
      options: options,
    );
    return DoctorProfile.fromJson(result as Map<String, dynamic>);
  }

  /// GET /admin/doctors/{doctorId}/payout-details
  ///
  /// Decrypt a practitioner's payout details, and record that it happened
  ///
  /// The **only** endpoint anywhere that returns these in plaintext. It writes
  /// `doctor.payout_details.viewed` to the audit log before it answers — reading
  /// somebody's bank account should leave a trace, and one that cannot be turned off
  /// by whoever is doing the reading.
  Future<PayoutDetailsFull> adminGetDoctorPayoutDetails({
    required ObjectId doctorId,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/admin/doctors/${Uri.encodeComponent(doctorId.toString())}/payout-details',
      options: options,
    );
    return PayoutDetailsFull.fromJson(result as Map<String, dynamic>);
  }

  /// GET /admin/profile-changes
  Future<DoctorProfileChangeList> adminListProfileChanges({
    int? page,
    int? limit,
    DoctorProfileChangeStatus? status,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/admin/profile-changes',
      query: <String, dynamic>{
        "page": page,
        "limit": limit,
        "status": status?.wire,
      },
      options: options,
    );
    return DoctorProfileChangeList.fromJson(result as Map<String, dynamic>);
  }

  /// POST /admin/profile-changes/{changeId}/approve
  ///
  /// Applies the requested fields across `users` and `doctorProfiles` in one
  /// transaction — a name lives on one and everything else on the other, and a
  /// half-applied change would leave a practitioner's prescriptions carrying a name
  /// that no longer matches their profile.
  Future<DoctorProfileChange> adminApproveProfileChange({
    required ObjectId changeId,
    ReviewProfileChangeRequest? body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'post',
      '/admin/profile-changes/${Uri.encodeComponent(changeId.toString())}/approve',
      body: body == null ? null : body.toJson(),
      options: options,
    );
    return DoctorProfileChange.fromJson(result as Map<String, dynamic>);
  }

  /// POST /admin/profile-changes/{changeId}/reject
  ///
  /// The approved profile survives untouched. The request stays on file with the
  /// reviewer's note so the practitioner can correct it and submit again.
  Future<DoctorProfileChange> adminRejectProfileChange({
    required ObjectId changeId,
    ReviewProfileChangeRequest? body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'post',
      '/admin/profile-changes/${Uri.encodeComponent(changeId.toString())}/reject',
      body: body == null ? null : body.toJson(),
      options: options,
    );
    return DoctorProfileChange.fromJson(result as Map<String, dynamic>);
  }

  /// GET /admin/franchises
  Future<FranchiseList> adminListFranchises({
    int? page,
    int? limit,
    String? q,
    String? state,
    String? district,
    FranchiseStatus? status,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/admin/franchises',
      query: <String, dynamic>{
        "page": page,
        "limit": limit,
        "q": q,
        "state": state,
        "district": district,
        "status": status?.wire,
      },
      options: options,
    );
    return FranchiseList.fromJson(result as Map<String, dynamic>);
  }

  /// POST /admin/franchises
  Future<Franchise> adminCreateFranchise({
    required FranchiseInput body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'post',
      '/admin/franchises',
      body: body.toJson(),
      options: options,
    );
    return Franchise.fromJson(result as Map<String, dynamic>);
  }

  /// GET /admin/franchises/facets
  ///
  /// The states and districts actually present
  ///
  /// Declared before `/{franchiseId}` so the router does not read `facets` as an id.
  Future<FranchiseFacets> adminFranchiseFacets({
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/admin/franchises/facets',
      options: options,
    );
    return FranchiseFacets.fromJson(result as Map<String, dynamic>);
  }

  /// GET /admin/franchises/{franchiseId}
  Future<Franchise> adminGetFranchise({
    required ObjectId franchiseId,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/admin/franchises/${Uri.encodeComponent(franchiseId.toString())}',
      options: options,
    );
    return Franchise.fromJson(result as Map<String, dynamic>);
  }

  /// PATCH /admin/franchises/{franchiseId}
  Future<Franchise> adminUpdateFranchise({
    required ObjectId franchiseId,
    required FranchiseInput body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'patch',
      '/admin/franchises/${Uri.encodeComponent(franchiseId.toString())}',
      body: body.toJson(),
      options: options,
    );
    return Franchise.fromJson(result as Map<String, dynamic>);
  }

  /// GET /admin/banners
  Future<LandingBannerList> adminListBanners({
    int? page,
    int? limit,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/admin/banners',
      query: <String, dynamic>{
        "page": page,
        "limit": limit,
      },
      options: options,
    );
    return LandingBannerList.fromJson(result as Map<String, dynamic>);
  }

  /// POST /admin/banners
  Future<LandingBanner> adminCreateBanner({
    required LandingBannerInput body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'post',
      '/admin/banners',
      body: body.toJson(),
      options: options,
    );
    return LandingBanner.fromJson(result as Map<String, dynamic>);
  }

  /// PATCH /admin/banners/{bannerId}
  Future<LandingBanner> adminUpdateBanner({
    required ObjectId bannerId,
    required LandingBannerInput body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'patch',
      '/admin/banners/${Uri.encodeComponent(bannerId.toString())}',
      body: body.toJson(),
      options: options,
    );
    return LandingBanner.fromJson(result as Map<String, dynamic>);
  }

  /// DELETE /admin/banners/{bannerId}
  Future<Acknowledgement> adminDeleteBanner({
    required ObjectId bannerId,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'delete',
      '/admin/banners/${Uri.encodeComponent(bannerId.toString())}',
      options: options,
    );
    return Acknowledgement.fromJson(result as Map<String, dynamic>);
  }

  /// GET /admin/landing-sections
  ///
  /// Every key, including ones never configured — an admin needs to see what *can* be
  /// overridden, not only what has been.
  Future<LandingSectionList> adminListLandingSections({
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/admin/landing-sections',
      options: options,
    );
    return LandingSectionList.fromJson(result as Map<String, dynamic>);
  }

  /// PUT /admin/landing-sections/{sectionKey}
  ///
  /// A null field clears the override and returns that surface to the built-in copy
  /// in the message files.
  Future<LandingSection> adminUpdateLandingSection({
    required LandingSectionKey sectionKey,
    required LandingSectionInput body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'put',
      '/admin/landing-sections/${Uri.encodeComponent(sectionKey.toString())}',
      body: body.toJson(),
      options: options,
    );
    return LandingSection.fromJson(result as Map<String, dynamic>);
  }

  /// GET /admin/consultations
  ///
  /// Live monitor and stuck-call detection
  Future<ConsultationList> adminListConsultations({
    int? page,
    int? limit,
    ConsultationStatus? status,
    bool? stuck,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/admin/consultations',
      query: <String, dynamic>{
        "page": page,
        "limit": limit,
        "status": status?.wire,
        "stuck": stuck,
      },
      options: options,
    );
    return ConsultationList.fromJson(result as Map<String, dynamic>);
  }

  /// POST /admin/consultations/{consultationId}/force-end
  Future<Consultation> adminForceEndConsultation({
    required ObjectId consultationId,
    AdminNoteRequest? body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'post',
      '/admin/consultations/${Uri.encodeComponent(consultationId.toString())}/force-end',
      body: body == null ? null : body.toJson(),
      options: options,
    );
    return Consultation.fromJson(result as Map<String, dynamic>);
  }

  /// GET /admin/products
  Future<ProductList> adminListProducts({
    int? page,
    int? limit,
    String? q,
    bool? lowStock,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/admin/products',
      query: <String, dynamic>{
        "page": page,
        "limit": limit,
        "q": q,
        "lowStock": lowStock,
      },
      options: options,
    );
    return ProductList.fromJson(result as Map<String, dynamic>);
  }

  /// POST /admin/products
  Future<Product> adminCreateProduct({
    required ProductInput body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'post',
      '/admin/products',
      body: body.toJson(),
      options: options,
    );
    return Product.fromJson(result as Map<String, dynamic>);
  }

  /// PATCH /admin/products/{productId}
  Future<Product> adminUpdateProduct({
    required ObjectId productId,
    required ProductInput body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'patch',
      '/admin/products/${Uri.encodeComponent(productId.toString())}',
      body: body.toJson(),
      options: options,
    );
    return Product.fromJson(result as Map<String, dynamic>);
  }

  /// DELETE /admin/products/{productId}
  ///
  /// Soft delete — `_deleted` on a user-facing record, never a hard delete.
  Future<Acknowledgement> adminDeleteProduct({
    required ObjectId productId,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'delete',
      '/admin/products/${Uri.encodeComponent(productId.toString())}',
      options: options,
    );
    return Acknowledgement.fromJson(result as Map<String, dynamic>);
  }

  /// POST /admin/products/{productId}/stock
  Future<Product> adminAdjustStock({
    required ObjectId productId,
    required StockAdjustmentRequest body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'post',
      '/admin/products/${Uri.encodeComponent(productId.toString())}/stock',
      body: body.toJson(),
      options: options,
    );
    return Product.fromJson(result as Map<String, dynamic>);
  }

  /// GET /admin/orders
  ///
  /// Fulfilment queue
  Future<OrderList> adminListOrders({
    int? page,
    int? limit,
    OrderStatus? status,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/admin/orders',
      query: <String, dynamic>{
        "page": page,
        "limit": limit,
        "status": status?.wire,
      },
      options: options,
    );
    return OrderList.fromJson(result as Map<String, dynamic>);
  }

  /// PATCH /admin/orders/{orderId}/status
  ///
  /// Transitions go through the OrderService state machine. An illegal transition
  /// throws; it does not silently no-op.
  Future<Order> adminUpdateOrderStatus({
    required ObjectId orderId,
    required UpdateOrderStatusRequest body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'patch',
      '/admin/orders/${Uri.encodeComponent(orderId.toString())}/status',
      body: body.toJson(),
      options: options,
    );
    return Order.fromJson(result as Map<String, dynamic>);
  }

  /// POST /admin/orders/{orderId}/dispatch
  ///
  /// Book the shipment once the parcel is made up
  ///
  /// Hands the order to the configured delivery provider and records the tracking
  /// details on it. With `ManualDeliveryProvider` — the default until a courier
  /// account exists — this assigns an internal reference so the order can move
  /// through the fulfilment states and the customer sees a tracking page.
  Future<Acknowledgement> adminDispatchOrder({
    required ObjectId orderId,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'post',
      '/admin/orders/${Uri.encodeComponent(orderId.toString())}/dispatch',
      options: options,
    );
    return Acknowledgement.fromJson(result as Map<String, dynamic>);
  }

  /// GET /admin/payouts/summary
  ///
  /// Pending and paid balances per practitioner
  ///
  /// Declared **before** `/admin/payouts/{payoutId}` on purpose — a router that
  /// matched the parameterised path first would read `summary` as an id.
  Future<PayoutSummary> adminPayoutSummary({
    String? from,
    String? to,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/admin/payouts/summary',
      query: <String, dynamic>{
        "from": from,
        "to": to,
      },
      options: options,
    );
    return PayoutSummary.fromJson(result as Map<String, dynamic>);
  }

  /// GET /admin/payouts
  Future<DoctorPayoutList> adminListPayouts({
    int? page,
    int? limit,
    ObjectId? doctorId,
    PayoutStatus? status,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/admin/payouts',
      query: <String, dynamic>{
        "page": page,
        "limit": limit,
        "doctorId": doctorId,
        "status": status?.wire,
      },
      options: options,
    );
    return DoctorPayoutList.fromJson(result as Map<String, dynamic>);
  }

  /// POST /admin/payouts
  ///
  /// Gather a practitioner's unpaid earnings into a payout batch
  ///
  /// Every consultation belongs to at most one payout, and that is enforced by a
  /// **unique multikey index** on `consultationIds` rather than by a check — two
  /// admins creating overlapping batches at the same moment is exactly the race an
  /// application-level guard loses (CLAUDE.md rule 6).
  Future<DoctorPayout> adminCreatePayout({
    required CreatePayoutRequest body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'post',
      '/admin/payouts',
      body: body.toJson(),
      options: options,
    );
    return DoctorPayout.fromJson(result as Map<String, dynamic>);
  }

  /// PATCH /admin/payouts/{payoutId}
  Future<DoctorPayout> adminUpdatePayout({
    required ObjectId payoutId,
    required UpdatePayoutRequest body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'patch',
      '/admin/payouts/${Uri.encodeComponent(payoutId.toString())}',
      body: body.toJson(),
      options: options,
    );
    return DoctorPayout.fromJson(result as Map<String, dynamic>);
  }

  /// POST /admin/refunds
  ///
  /// Manual refund
  ///
  /// Idempotency is the unique sparse index on `consultationId`/`orderId`
  /// (CLAUDE.md rule 6). A duplicate attempt fails at the database and is reported
  /// as already refunded — it is not guarded by an application-level `if`.
  Future<Refund> adminCreateRefund({
    required CreateRefundRequest body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'post',
      '/admin/refunds',
      body: body.toJson(),
      options: options,
    );
    return Refund.fromJson(result as Map<String, dynamic>);
  }

  /// GET /admin/reviews
  Future<ReviewList> adminListReviews({
    int? page,
    int? limit,
    ReviewStatus? status,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/admin/reviews',
      query: <String, dynamic>{
        "page": page,
        "limit": limit,
        "status": status?.wire,
      },
      options: options,
    );
    return ReviewList.fromJson(result as Map<String, dynamic>);
  }

  /// PATCH /admin/reviews/{reviewId}
  Future<Review> adminModerateReview({
    required ObjectId reviewId,
    required ModerateReviewRequest body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'patch',
      '/admin/reviews/${Uri.encodeComponent(reviewId.toString())}',
      body: body.toJson(),
      options: options,
    );
    return Review.fromJson(result as Map<String, dynamic>);
  }

  /// GET /admin/analytics/{metric}
  Future<AnalyticsReport> getAdminAnalytics({
    required AnalyticsMetric metric,
    String? from,
    String? to,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/admin/analytics/${Uri.encodeComponent(metric.toString())}',
      query: <String, dynamic>{
        "from": from,
        "to": to,
      },
      options: options,
    );
    return AnalyticsReport.fromJson(result as Map<String, dynamic>);
  }

  /// GET /admin/audit-logs
  ///
  /// Append-only. There is no update or delete path in the codebase.
  Future<AuditLogList> adminListAuditLogs({
    int? page,
    int? limit,
    String? action,
    String? entityType,
    ObjectId? actorId,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/admin/audit-logs',
      query: <String, dynamic>{
        "page": page,
        "limit": limit,
        "action": action,
        "entityType": entityType,
        "actorId": actorId,
      },
      options: options,
    );
    return AuditLogList.fromJson(result as Map<String, dynamic>);
  }

  /// GET /admin/settings
  Future<Settings> getAdminSettings({
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'get',
      '/admin/settings',
      options: options,
    );
    return Settings.fromJson(result as Map<String, dynamic>);
  }

  /// PUT /admin/settings
  Future<Settings> updateAdminSettings({
    required SettingsInput body,
    RequestOptions? options,
  }) async {
    final dynamic result = await transport.send(
      'put',
      '/admin/settings',
      body: body.toJson(),
      options: options,
    );
    return Settings.fromJson(result as Map<String, dynamic>);
  }
}
