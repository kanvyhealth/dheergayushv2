// GENERATED FILE — DO NOT EDIT.
//
// Produced by `pnpm generate:clients` from packages/contracts/openapi.yaml.
// Edit the spec and regenerate. CI regenerates and fails if this file changes,
// which is what stops the Flutter app drifting from the web app (spec 6.2).


/// 24-character hexadecimal MongoDB ObjectId.
typedef ObjectId = String;

/// Money, in paise. Integer everywhere — no floats in the money path
/// (CLAUDE.md rule 5). 49900 is ₹499.
typedef Paise = int;

/// Basis points — hundredths of a percent. 1500 is 15%.
///
/// A rate is money-adjacent, so it obeys the same rule as money itself: integer,
/// never a float (CLAUDE.md rule 5). A percentage stored as `15.0` invites
/// `0.15` somewhere else and the two are indistinguishable in a JSON body until
/// somebody is paid a hundredth of what they are owed. Basis points also make
/// 12.5% representable, which a whole-number percent does not.
typedef Bps = int;

enum DeletionRequestStatus {
  pending("pending"),
  completed("completed"),
  rejected("rejected");

  const DeletionRequestStatus(this.wire);

  /// The value that travels on the wire. Never switch on `name`.
  final String wire;

  static DeletionRequestStatus fromWire(String value) {
    for (final DeletionRequestStatus member in values) {
      if (member.wire == value) return member;
    }
    throw ArgumentError.value(value, 'value', 'Unknown DeletionRequestStatus');
  }
}

class DeletionRequest {
  const DeletionRequest({
    required this.id,
    required this.status,
    this.reason,
    required this.requestedAt,
    this.actionedAt,
    this.rejectionReason,
    required this.retentionNotice,
  });

  factory DeletionRequest.fromJson(Map<String, dynamic> json) => DeletionRequest(
        id: json["id"] as String,
        status: DeletionRequestStatus.fromWire(json["status"] as String),
        reason: json["reason"] == null ? null : json["reason"] as String,
        requestedAt: json["requestedAt"] as String,
        actionedAt: json["actionedAt"] == null ? null : json["actionedAt"] as String,
        rejectionReason: json["rejectionReason"] == null ? null : json["rejectionReason"] as String,
        retentionNotice: json["retentionNotice"] as String,
      );

  final ObjectId id;
  final DeletionRequestStatus status;
  /// Why the patient asked. Optional, and never required of them.
  final String? reason;
  final String requestedAt;
  final String? actionedAt;
  /// Shown to the patient when an erasure is refused.
  final String? rejectionReason;
  /// What will survive the erasure and under which rule. Carried on the response
  /// rather than left to the UI, so every client says the same thing about a
  /// statutory obligation.
  final String retentionNotice;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["id"] = id;
    json["status"] = status.wire;
    if (reason != null) json["reason"] = reason!;
    json["requestedAt"] = requestedAt;
    if (actionedAt != null) json["actionedAt"] = actionedAt!;
    if (rejectionReason != null) json["rejectionReason"] = rejectionReason!;
    json["retentionNotice"] = retentionNotice;
    return json;
  }
}

class DeletionRequestInput {
  const DeletionRequestInput({
    required this.confirm,
    this.reason,
  });

  factory DeletionRequestInput.fromJson(Map<String, dynamic> json) => DeletionRequestInput(
        confirm: json["confirm"] as bool,
        reason: json["reason"] == null ? null : json["reason"] as String,
      );

  /// Must be `true`. An erasure request is not something to arrive at by a
  /// mis-click, and a body that means nothing but "yes" makes the intent
  /// explicit in the audit record.
  final bool confirm;
  final String? reason;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["confirm"] = confirm;
    if (reason != null) json["reason"] = reason!;
    return json;
  }
}

/// An envelope rather than a nullable body, because "no open request" is the
/// common answer and a client should not have to tell an empty response from a
/// failed one. `request` is simply absent when there is none — the same way
/// `Order.delivery` is absent before a parcel is booked.
class DeletionRequestEnvelope {
  const DeletionRequestEnvelope({
    this.request,
  });

  factory DeletionRequestEnvelope.fromJson(Map<String, dynamic> json) => DeletionRequestEnvelope(
        request: json["request"] == null ? null : DeletionRequest.fromJson(json["request"] as Map<String, dynamic>),
      );

  final DeletionRequest? request;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    if (request != null) json["request"] = request!.toJson();
    return json;
  }
}

class DeletionRequestList {
  const DeletionRequestList({
    required this.items,
    required this.page,
    required this.limit,
    required this.total,
  });

  factory DeletionRequestList.fromJson(Map<String, dynamic> json) => DeletionRequestList(
        items: (json["items"] as List<dynamic>).map((dynamic e) => DeletionRequest.fromJson(e as Map<String, dynamic>)).toList(),
        page: (json["page"] as num).toInt(),
        limit: (json["limit"] as num).toInt(),
        total: (json["total"] as num).toInt(),
      );

  final List<DeletionRequest> items;
  final int page;
  final int limit;
  final int total;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["items"] = items.map((DeletionRequest e) => e.toJson()).toList();
    json["page"] = page;
    json["limit"] = limit;
    json["total"] = total;
    return json;
  }
}

enum DeletionAction {
  complete("complete"),
  reject("reject");

  const DeletionAction(this.wire);

  /// The value that travels on the wire. Never switch on `name`.
  final String wire;

  static DeletionAction fromWire(String value) {
    for (final DeletionAction member in values) {
      if (member.wire == value) return member;
    }
    throw ArgumentError.value(value, 'value', 'Unknown DeletionAction');
  }
}

class DeletionActionInput {
  const DeletionActionInput({
    required this.action,
    this.rejectionReason,
  });

  factory DeletionActionInput.fromJson(Map<String, dynamic> json) => DeletionActionInput(
        action: DeletionAction.fromWire(json["action"] as String),
        rejectionReason: json["rejectionReason"] == null ? null : json["rejectionReason"] as String,
      );

  final DeletionAction action;
  final String? rejectionReason;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["action"] = action.wire;
    if (rejectionReason != null) json["rejectionReason"] = rejectionReason!;
    return json;
  }
}

enum DataExportFileKind {
  prescription("prescription"),
  report("report");

  const DataExportFileKind(this.wire);

  /// The value that travels on the wire. Never switch on `name`.
  final String wire;

  static DataExportFileKind fromWire(String value) {
    for (final DataExportFileKind member in values) {
      if (member.wire == value) return member;
    }
    throw ArgumentError.value(value, 'value', 'Unknown DataExportFileKind');
  }
}

class DataExportFile {
  const DataExportFile({
    required this.kind,
    required this.label,
    required this.createdAt,
    required this.downloadUrl,
    required this.expiresAt,
  });

  factory DataExportFile.fromJson(Map<String, dynamic> json) => DataExportFile(
        kind: DataExportFileKind.fromWire(json["kind"] as String),
        label: json["label"] as String,
        createdAt: json["createdAt"] as String,
        downloadUrl: json["downloadUrl"] as String,
        expiresAt: json["expiresAt"] as String,
      );

  final DataExportFileKind kind;
  final String label;
  final String createdAt;
  /// Short-lived and single-purpose. Not a permanent link.
  final String downloadUrl;
  final String expiresAt;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["kind"] = kind.wire;
    json["label"] = label;
    json["createdAt"] = createdAt;
    json["downloadUrl"] = downloadUrl;
    json["expiresAt"] = expiresAt;
    return json;
  }
}

/// DPDP Act 2023 requires consent to be demonstrable, which means queryable — not
/// a boolean somewhere but a record of when it was given and to what.
class ConsentRecord {
  const ConsentRecord({
    this.consentedAt,
    this.policyVersion,
  });

  factory ConsentRecord.fromJson(Map<String, dynamic> json) => ConsentRecord(
        consentedAt: json["consentedAt"] == null ? null : json["consentedAt"] as String,
        policyVersion: json["policyVersion"] == null ? null : json["policyVersion"] as String,
      );

  final String? consentedAt;
  /// The privacy notice in force when consent was given.
  final String? policyVersion;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    if (consentedAt != null) json["consentedAt"] = consentedAt!;
    if (policyVersion != null) json["policyVersion"] = policyVersion!;
    return json;
  }
}

enum UserRole {
  patient("patient"),
  doctor("doctor"),
  admin("admin");

  const UserRole(this.wire);

  /// The value that travels on the wire. Never switch on `name`.
  final String wire;

  static UserRole fromWire(String value) {
    for (final UserRole member in values) {
      if (member.wire == value) return member;
    }
    throw ArgumentError.value(value, 'value', 'Unknown UserRole');
  }
}

enum Gender {
  male("male"),
  female("female"),
  other("other");

  const Gender(this.wire);

  /// The value that travels on the wire. Never switch on `name`.
  final String wire;

  static Gender fromWire(String value) {
    for (final Gender member in values) {
      if (member.wire == value) return member;
    }
    throw ArgumentError.value(value, 'value', 'Unknown Gender');
  }
}

class Address {
  const Address({
    required this.id,
    required this.label,
    required this.line1,
    this.line2,
    required this.city,
    required this.state,
    required this.pincode,
    required this.isDefault,
  });

  factory Address.fromJson(Map<String, dynamic> json) => Address(
        id: json["id"] as String,
        label: json["label"] as String,
        line1: json["line1"] as String,
        line2: json["line2"] == null ? null : json["line2"] as String,
        city: json["city"] as String,
        state: json["state"] as String,
        pincode: json["pincode"] as String,
        isDefault: json["isDefault"] as bool,
      );

  final ObjectId id;
  final String label;
  final String line1;
  final String? line2;
  final String city;
  final String state;
  final String pincode;
  final bool isDefault;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["id"] = id;
    json["label"] = label;
    json["line1"] = line1;
    if (line2 != null) json["line2"] = line2!;
    json["city"] = city;
    json["state"] = state;
    json["pincode"] = pincode;
    json["isDefault"] = isDefault;
    return json;
  }
}

enum UserStatus {
  active("active"),
  suspended("suspended");

  const UserStatus(this.wire);

  /// The value that travels on the wire. Never switch on `name`.
  final String wire;

  static UserStatus fromWire(String value) {
    for (final UserStatus member in values) {
      if (member.wire == value) return member;
    }
    throw ArgumentError.value(value, 'value', 'Unknown UserStatus');
  }
}

class User {
  const User({
    required this.id,
    required this.role,
    required this.phone,
    required this.name,
    this.email,
    this.gender,
    this.dateOfBirth,
    required this.preferredLanguage,
    required this.timezone,
    this.addresses,
    this.occupation,
    this.allergies,
    this.consentedAt,
    required this.status,
    this.profileCompletedAt,
    required this.createdAt,
  });

  factory User.fromJson(Map<String, dynamic> json) => User(
        id: json["id"] as String,
        role: UserRole.fromWire(json["role"] as String),
        phone: json["phone"] as String,
        name: json["name"] as String,
        email: json["email"] == null ? null : json["email"] as String,
        gender: json["gender"] == null ? null : Gender.fromWire(json["gender"] as String),
        dateOfBirth: json["dateOfBirth"] == null ? null : json["dateOfBirth"] as String,
        preferredLanguage: json["preferredLanguage"] as String,
        timezone: json["timezone"] as String,
        addresses: json["addresses"] == null ? null : (json["addresses"] as List<dynamic>).map((dynamic e) => Address.fromJson(e as Map<String, dynamic>)).toList(),
        occupation: json["occupation"] == null ? null : json["occupation"] as String,
        allergies: json["allergies"] == null ? null : (json["allergies"] as List<dynamic>).map((dynamic e) => e as String).toList(),
        consentedAt: json["consentedAt"] == null ? null : json["consentedAt"] as String,
        status: UserStatus.fromWire(json["status"] as String),
        profileCompletedAt: json["profileCompletedAt"] == null ? null : json["profileCompletedAt"] as String,
        createdAt: json["createdAt"] as String,
      );

  final ObjectId id;
  final UserRole role;
  /// E.164. Redacted from every log line (CLAUDE.md rule 8).
  final String phone;
  final String name;
  final String? email;
  final Gender? gender;
  final String? dateOfBirth;
  final String preferredLanguage;
  /// IANA zone, defaulting to `Asia/Kolkata`. Answers "where is this person",
  /// which is a different question from the timezone a medicine reminder is
  /// anchored to — changing this does not reschedule a course already running.
  final String timezone;
  final List<Address>? addresses;
  /// Patient-authored, and clinically relevant in Ayurveda — a weaver's shoulder
  /// and a driver's back are different conversations. Read-only to a practitioner:
  /// it is the patient's account of themselves, not a field a doctor corrects.
  final String? occupation;
  /// Patient-authored. Shown to the treating practitioner during a consultation.
  final List<String>? allergies;
  /// DPDP Act 2023 consent capture.
  final String? consentedAt;
  final UserStatus status;
  /// Set when the user finishes first-time profile setup (save or skip). Null
  /// means they still owe the onboarding step after registration.
  final String? profileCompletedAt;
  final String createdAt;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["id"] = id;
    json["role"] = role.wire;
    json["phone"] = phone;
    json["name"] = name;
    if (email != null) json["email"] = email!;
    if (gender != null) json["gender"] = gender!.wire;
    if (dateOfBirth != null) json["dateOfBirth"] = dateOfBirth!;
    json["preferredLanguage"] = preferredLanguage;
    json["timezone"] = timezone;
    if (addresses != null) json["addresses"] = addresses!.map((Address e) => e.toJson()).toList();
    if (occupation != null) json["occupation"] = occupation!;
    if (allergies != null) json["allergies"] = allergies!.map((String e) => e).toList();
    if (consentedAt != null) json["consentedAt"] = consentedAt!;
    json["status"] = status.wire;
    if (profileCompletedAt != null) json["profileCompletedAt"] = profileCompletedAt!;
    json["createdAt"] = createdAt;
    return json;
  }
}

enum ConsultationType {
  paid("paid"),
  followUp("follow_up");

  const ConsultationType(this.wire);

  /// The value that travels on the wire. Never switch on `name`.
  final String wire;

  static ConsultationType fromWire(String value) {
    for (final ConsultationType member in values) {
      if (member.wire == value) return member;
    }
    throw ArgumentError.value(value, 'value', 'Unknown ConsultationType');
  }
}

/// created -> awaiting_payment -> ringing -> accepted -> in_call -> completed,
/// with rejected / timeout / cancelled / failed -> refunded as terminal branches.
/// Transitions are enforced by the state machine in ConsultationService; an
/// illegal transition throws rather than silently no-opping.
enum ConsultationStatus {
  created("created"),
  awaitingPayment("awaiting_payment"),
  ringing("ringing"),
  accepted("accepted"),
  inCall("in_call"),
  completed("completed"),
  rejected("rejected"),
  timeout("timeout"),
  cancelled("cancelled"),
  failed("failed"),
  refunded("refunded");

  const ConsultationStatus(this.wire);

  /// The value that travels on the wire. Never switch on `name`.
  final String wire;

  static ConsultationStatus fromWire(String value) {
    for (final ConsultationStatus member in values) {
      if (member.wire == value) return member;
    }
    throw ArgumentError.value(value, 'value', 'Unknown ConsultationStatus');
  }
}

class ConsultationTimestamps {
  const ConsultationTimestamps({
    this.ringingAt,
    this.acceptedAt,
    this.joinedAt,
    this.endedAt,
  });

  factory ConsultationTimestamps.fromJson(Map<String, dynamic> json) => ConsultationTimestamps(
        ringingAt: json["ringingAt"] == null ? null : json["ringingAt"] as String,
        acceptedAt: json["acceptedAt"] == null ? null : json["acceptedAt"] as String,
        joinedAt: json["joinedAt"] == null ? null : json["joinedAt"] as String,
        endedAt: json["endedAt"] == null ? null : json["endedAt"] as String,
      );

  final String? ringingAt;
  final String? acceptedAt;
  final String? joinedAt;
  final String? endedAt;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    if (ringingAt != null) json["ringingAt"] = ringingAt!;
    if (acceptedAt != null) json["acceptedAt"] = acceptedAt!;
    if (joinedAt != null) json["joinedAt"] = joinedAt!;
    if (endedAt != null) json["endedAt"] = endedAt!;
    return json;
  }
}

/// `...JoinedAt` and `...LeftAt` are the edges of a participant's presence in the
/// call; `...LastSeenAt` is their most recent heartbeat. The three answer
/// different questions — "did they ever arrive", "did they say goodbye", and "are
/// they still there right now" — and a dropped network only moves the third.
class ConsultationParticipants {
  const ConsultationParticipants({
    this.patientJoinedAt,
    this.doctorJoinedAt,
    this.patientLeftAt,
    this.doctorLeftAt,
    this.patientLastSeenAt,
    this.doctorLastSeenAt,
  });

  factory ConsultationParticipants.fromJson(Map<String, dynamic> json) => ConsultationParticipants(
        patientJoinedAt: json["patientJoinedAt"] == null ? null : json["patientJoinedAt"] as String,
        doctorJoinedAt: json["doctorJoinedAt"] == null ? null : json["doctorJoinedAt"] as String,
        patientLeftAt: json["patientLeftAt"] == null ? null : json["patientLeftAt"] as String,
        doctorLeftAt: json["doctorLeftAt"] == null ? null : json["doctorLeftAt"] as String,
        patientLastSeenAt: json["patientLastSeenAt"] == null ? null : json["patientLastSeenAt"] as String,
        doctorLastSeenAt: json["doctorLastSeenAt"] == null ? null : json["doctorLastSeenAt"] as String,
      );

  final String? patientJoinedAt;
  final String? doctorJoinedAt;
  final String? patientLeftAt;
  final String? doctorLeftAt;
  final String? patientLastSeenAt;
  final String? doctorLastSeenAt;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    if (patientJoinedAt != null) json["patientJoinedAt"] = patientJoinedAt!;
    if (doctorJoinedAt != null) json["doctorJoinedAt"] = doctorJoinedAt!;
    if (patientLeftAt != null) json["patientLeftAt"] = patientLeftAt!;
    if (doctorLeftAt != null) json["doctorLeftAt"] = doctorLeftAt!;
    if (patientLastSeenAt != null) json["patientLastSeenAt"] = patientLastSeenAt!;
    if (doctorLastSeenAt != null) json["doctorLastSeenAt"] = doctorLastSeenAt!;
    return json;
  }
}

enum ConsultationFailureReason {
  tokenError("token_error"),
  noPeer("no_peer"),
  joinFailed("join_failed"),
  networkLost("network_lost"),
  other("other");

  const ConsultationFailureReason(this.wire);

  /// The value that travels on the wire. Never switch on `name`.
  final String wire;

  static ConsultationFailureReason fromWire(String value) {
    for (final ConsultationFailureReason member in values) {
      if (member.wire == value) return member;
    }
    throw ArgumentError.value(value, 'value', 'Unknown ConsultationFailureReason');
  }
}

enum CancelledBy {
  patient("patient"),
  doctor("doctor"),
  system("system");

  const CancelledBy(this.wire);

  /// The value that travels on the wire. Never switch on `name`.
  final String wire;

  static CancelledBy fromWire(String value) {
    for (final CancelledBy member in values) {
      if (member.wire == value) return member;
    }
    throw ArgumentError.value(value, 'value', 'Unknown CancelledBy');
  }
}

/// Immutable, written at creation. The only kind of denormalisation permitted —
/// a fee change or a name correction must not rewrite history.
class ConsultationSnapshot {
  const ConsultationSnapshot({
    required this.doctorName,
    required this.doctorRegNo,
    required this.fee,
  });

  factory ConsultationSnapshot.fromJson(Map<String, dynamic> json) => ConsultationSnapshot(
        doctorName: json["doctorName"] as String,
        doctorRegNo: json["doctorRegNo"] as String,
        fee: (json["fee"] as num).toInt(),
      );

  final String doctorName;
  final String doctorRegNo;
  final Paise fee;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["doctorName"] = doctorName;
    json["doctorRegNo"] = doctorRegNo;
    json["fee"] = fee;
    return json;
  }
}

class Consultation {
  const Consultation({
    required this.id,
    required this.patientId,
    required this.doctorId,
    required this.type,
    required this.status,
    required this.roomId,
    required this.agoraChannel,
    this.paymentId,
    this.followUpPlanId,
    this.refundId,
    this.symptoms,
    this.reportIds,
    this.scheduledAt,
    required this.timestamps,
    required this.participants,
    this.failureReason,
    this.cancelledBy,
    required this.snapshot,
    required this.createdAt,
  });

  factory Consultation.fromJson(Map<String, dynamic> json) => Consultation(
        id: json["id"] as String,
        patientId: json["patientId"] as String,
        doctorId: json["doctorId"] as String,
        type: ConsultationType.fromWire(json["type"] as String),
        status: ConsultationStatus.fromWire(json["status"] as String),
        roomId: json["roomId"] as String,
        agoraChannel: json["agoraChannel"] as String,
        paymentId: json["paymentId"] == null ? null : json["paymentId"] as String,
        followUpPlanId: json["followUpPlanId"] == null ? null : json["followUpPlanId"] as String,
        refundId: json["refundId"] == null ? null : json["refundId"] as String,
        symptoms: json["symptoms"] == null ? null : json["symptoms"] as String,
        reportIds: json["reportIds"] == null ? null : (json["reportIds"] as List<dynamic>).map((dynamic e) => e as String).toList(),
        scheduledAt: json["scheduledAt"] == null ? null : json["scheduledAt"] as String,
        timestamps: ConsultationTimestamps.fromJson(json["timestamps"] as Map<String, dynamic>),
        participants: ConsultationParticipants.fromJson(json["participants"] as Map<String, dynamic>),
        failureReason: json["failureReason"] == null ? null : ConsultationFailureReason.fromWire(json["failureReason"] as String),
        cancelledBy: json["cancelledBy"] == null ? null : CancelledBy.fromWire(json["cancelledBy"] as String),
        snapshot: ConsultationSnapshot.fromJson(json["snapshot"] as Map<String, dynamic>),
        createdAt: json["createdAt"] as String,
      );

  final ObjectId id;
  final ObjectId patientId;
  final ObjectId doctorId;
  final ConsultationType type;
  final ConsultationStatus status;
  /// Always `roomId(consultationId)` from the shared constants.
  final String roomId;
  /// Identical to `roomId`.
  final String agoraChannel;
  final ObjectId? paymentId;
  final ObjectId? followUpPlanId;
  final ObjectId? refundId;
  /// Clinical free text. Redacted from every log line.
  final String? symptoms;
  final List<ObjectId>? reportIds;
  /// null means on-demand.
  final String? scheduledAt;
  final ConsultationTimestamps timestamps;
  final ConsultationParticipants participants;
  final ConsultationFailureReason? failureReason;
  final CancelledBy? cancelledBy;
  final ConsultationSnapshot snapshot;
  final String createdAt;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["id"] = id;
    json["patientId"] = patientId;
    json["doctorId"] = doctorId;
    json["type"] = type.wire;
    json["status"] = status.wire;
    json["roomId"] = roomId;
    json["agoraChannel"] = agoraChannel;
    if (paymentId != null) json["paymentId"] = paymentId!;
    if (followUpPlanId != null) json["followUpPlanId"] = followUpPlanId!;
    if (refundId != null) json["refundId"] = refundId!;
    if (symptoms != null) json["symptoms"] = symptoms!;
    if (reportIds != null) json["reportIds"] = reportIds!.map((ObjectId e) => e).toList();
    if (scheduledAt != null) json["scheduledAt"] = scheduledAt!;
    json["timestamps"] = timestamps.toJson();
    json["participants"] = participants.toJson();
    if (failureReason != null) json["failureReason"] = failureReason!.wire;
    if (cancelledBy != null) json["cancelledBy"] = cancelledBy!.wire;
    json["snapshot"] = snapshot.toJson();
    json["createdAt"] = createdAt;
    return json;
  }
}

enum PrescriptionKind {
  digital("digital"),
  uploaded("uploaded");

  const PrescriptionKind(this.wire);

  /// The value that travels on the wire. Never switch on `name`.
  final String wire;

  static PrescriptionKind fromWire(String value) {
    for (final PrescriptionKind member in values) {
      if (member.wire == value) return member;
    }
    throw ArgumentError.value(value, 'value', 'Unknown PrescriptionKind');
  }
}

enum ProductForm {
  churna("churna"),
  kashaya("kashaya"),
  taila("taila"),
  ghrita("ghrita"),
  vati("vati"),
  bhasma("bhasma"),
  lehya("lehya"),
  other("other");

  const ProductForm(this.wire);

  /// The value that travels on the wire. Never switch on `name`.
  final String wire;

  static ProductForm fromWire(String value) {
    for (final ProductForm member in values) {
      if (member.wire == value) return member;
    }
    throw ArgumentError.value(value, 'value', 'Unknown ProductForm');
  }
}

class PrescriptionMedicine {
  const PrescriptionMedicine({
    this.productId,
    required this.name,
    this.form,
    required this.dosage,
    this.anupana,
    required this.timing,
    required this.durationDays,
    this.instructions,
    this.quantity,
  });

  factory PrescriptionMedicine.fromJson(Map<String, dynamic> json) => PrescriptionMedicine(
        productId: json["productId"] == null ? null : json["productId"] as String,
        name: json["name"] as String,
        form: json["form"] == null ? null : ProductForm.fromWire(json["form"] as String),
        dosage: json["dosage"] as String,
        anupana: json["anupana"] == null ? null : json["anupana"] as String,
        timing: json["timing"] as String,
        durationDays: (json["durationDays"] as num).toInt(),
        instructions: json["instructions"] == null ? null : json["instructions"] as String,
        quantity: json["quantity"] == null ? null : (json["quantity"] as num).toInt(),
      );

  /// Null when the medicine is not in our catalogue, which is a normal case
  /// rather than a gap — a Vaidya prescribes what the patient needs, and a
  /// platform that could only prescribe what it sells would be a shop with a
  /// doctor attached.
  final ObjectId? productId;
  final String name;
  final ProductForm? form;
  final String dosage;
  /// The vehicle the medicine is taken with.
  final String? anupana;
  final String timing;
  final int durationDays;
  final String? instructions;
  /// How many packs to dispense. Chosen by the practitioner, never derived from
  /// `dosage` or `timing` — those are free text a Vaidya types, and parsing prose
  /// that has a clinical consequence when it is read wrong is not something this
  /// platform does. Null on prescriptions issued before this field existed, and
  /// treated as 1.
  final int? quantity;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    if (productId != null) json["productId"] = productId!;
    json["name"] = name;
    if (form != null) json["form"] = form!.wire;
    json["dosage"] = dosage;
    if (anupana != null) json["anupana"] = anupana!;
    json["timing"] = timing;
    json["durationDays"] = durationDays;
    if (instructions != null) json["instructions"] = instructions!;
    if (quantity != null) json["quantity"] = quantity!;
    return json;
  }
}

/// Immutable. Printed on the PDF the patient shows a pharmacist.
class PrescriptionSnapshot {
  const PrescriptionSnapshot({
    required this.doctorName,
    required this.qualifications,
    required this.registrationNumber,
    required this.issuedAt,
  });

  factory PrescriptionSnapshot.fromJson(Map<String, dynamic> json) => PrescriptionSnapshot(
        doctorName: json["doctorName"] as String,
        qualifications: (json["qualifications"] as List<dynamic>).map((dynamic e) => e as String).toList(),
        registrationNumber: json["registrationNumber"] as String,
        issuedAt: json["issuedAt"] as String,
      );

  final String doctorName;
  final List<String> qualifications;
  final String registrationNumber;
  final String issuedAt;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["doctorName"] = doctorName;
    json["qualifications"] = qualifications.map((String e) => e).toList();
    json["registrationNumber"] = registrationNumber;
    json["issuedAt"] = issuedAt;
    return json;
  }
}

class Prescription {
  const Prescription({
    required this.id,
    required this.consultationId,
    required this.doctorId,
    required this.patientId,
    required this.kind,
    required this.medicines,
    this.advice,
    this.dietAdvice,
    this.followUpAfterDays,
    this.uploadedFileUrl,
    this.pdfUrl,
    this.supersedesId,
    required this.snapshot,
    this.createdAt,
  });

  factory Prescription.fromJson(Map<String, dynamic> json) => Prescription(
        id: json["id"] as String,
        consultationId: json["consultationId"] as String,
        doctorId: json["doctorId"] as String,
        patientId: json["patientId"] as String,
        kind: PrescriptionKind.fromWire(json["kind"] as String),
        medicines: (json["medicines"] as List<dynamic>).map((dynamic e) => PrescriptionMedicine.fromJson(e as Map<String, dynamic>)).toList(),
        advice: json["advice"] == null ? null : json["advice"] as String,
        dietAdvice: json["dietAdvice"] == null ? null : json["dietAdvice"] as String,
        followUpAfterDays: json["followUpAfterDays"] == null ? null : (json["followUpAfterDays"] as num).toInt(),
        uploadedFileUrl: json["uploadedFileUrl"] == null ? null : json["uploadedFileUrl"] as String,
        pdfUrl: json["pdfUrl"] == null ? null : json["pdfUrl"] as String,
        supersedesId: json["supersedesId"] == null ? null : json["supersedesId"] as String,
        snapshot: PrescriptionSnapshot.fromJson(json["snapshot"] as Map<String, dynamic>),
        createdAt: json["createdAt"] == null ? null : json["createdAt"] as String,
      );

  final ObjectId id;
  final ObjectId consultationId;
  final ObjectId doctorId;
  final ObjectId patientId;
  final PrescriptionKind kind;
  final List<PrescriptionMedicine> medicines;
  final String? advice;
  final String? dietAdvice;
  final int? followUpAfterDays;
  final String? uploadedFileUrl;
  final String? pdfUrl;
  final ObjectId? supersedesId;
  final PrescriptionSnapshot snapshot;
  final String? createdAt;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["id"] = id;
    json["consultationId"] = consultationId;
    json["doctorId"] = doctorId;
    json["patientId"] = patientId;
    json["kind"] = kind.wire;
    json["medicines"] = medicines.map((PrescriptionMedicine e) => e.toJson()).toList();
    if (advice != null) json["advice"] = advice!;
    if (dietAdvice != null) json["dietAdvice"] = dietAdvice!;
    if (followUpAfterDays != null) json["followUpAfterDays"] = followUpAfterDays!;
    if (uploadedFileUrl != null) json["uploadedFileUrl"] = uploadedFileUrl!;
    if (pdfUrl != null) json["pdfUrl"] = pdfUrl!;
    if (supersedesId != null) json["supersedesId"] = supersedesId!;
    json["snapshot"] = snapshot.toJson();
    if (createdAt != null) json["createdAt"] = createdAt!;
    return json;
  }
}

class MedicalReport {
  const MedicalReport({
    required this.id,
    required this.patientId,
    this.consultationId,
    this.fileUrl,
    required this.fileName,
    required this.mimeType,
    required this.sizeBytes,
    required this.createdAt,
  });

  factory MedicalReport.fromJson(Map<String, dynamic> json) => MedicalReport(
        id: json["id"] as String,
        patientId: json["patientId"] as String,
        consultationId: json["consultationId"] == null ? null : json["consultationId"] as String,
        fileUrl: json["fileUrl"] == null ? null : json["fileUrl"] as String,
        fileName: json["fileName"] as String,
        mimeType: json["mimeType"] as String,
        sizeBytes: (json["sizeBytes"] as num).toInt(),
        createdAt: json["createdAt"] as String,
      );

  final ObjectId id;
  final ObjectId patientId;
  final ObjectId? consultationId;
  /// Short-TTL signed URL, minted per request.
  final String? fileUrl;
  final String fileName;
  final String mimeType;
  final int sizeBytes;
  final String createdAt;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["id"] = id;
    json["patientId"] = patientId;
    if (consultationId != null) json["consultationId"] = consultationId!;
    if (fileUrl != null) json["fileUrl"] = fileUrl!;
    json["fileName"] = fileName;
    json["mimeType"] = mimeType;
    json["sizeBytes"] = sizeBytes;
    json["createdAt"] = createdAt;
    return json;
  }
}

/// Immutable snapshot. The price the patient actually paid.
class OrderItem {
  const OrderItem({
    required this.productId,
    required this.name,
    required this.brand,
    required this.sku,
    required this.unitPrice,
    required this.quantity,
    required this.gstRate,
  });

  factory OrderItem.fromJson(Map<String, dynamic> json) => OrderItem(
        productId: json["productId"] as String,
        name: json["name"] as String,
        brand: json["brand"] as String,
        sku: json["sku"] as String,
        unitPrice: (json["unitPrice"] as num).toInt(),
        quantity: (json["quantity"] as num).toInt(),
        gstRate: (json["gstRate"] as num).toInt(),
      );

  final ObjectId productId;
  final String name;
  final String brand;
  final String sku;
  final Paise unitPrice;
  final int quantity;
  final int gstRate;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["productId"] = productId;
    json["name"] = name;
    json["brand"] = brand;
    json["sku"] = sku;
    json["unitPrice"] = unitPrice;
    json["quantity"] = quantity;
    json["gstRate"] = gstRate;
    return json;
  }
}

/// Immutable snapshot, so editing the address book cannot rewrite an order.
class OrderAddress {
  const OrderAddress({
    required this.name,
    required this.phone,
    required this.line1,
    this.line2,
    required this.city,
    required this.state,
    required this.pincode,
  });

  factory OrderAddress.fromJson(Map<String, dynamic> json) => OrderAddress(
        name: json["name"] as String,
        phone: json["phone"] as String,
        line1: json["line1"] as String,
        line2: json["line2"] == null ? null : json["line2"] as String,
        city: json["city"] as String,
        state: json["state"] as String,
        pincode: json["pincode"] as String,
      );

  final String name;
  final String phone;
  final String line1;
  final String? line2;
  final String city;
  final String state;
  final String pincode;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["name"] = name;
    json["phone"] = phone;
    json["line1"] = line1;
    if (line2 != null) json["line2"] = line2!;
    json["city"] = city;
    json["state"] = state;
    json["pincode"] = pincode;
    return json;
  }
}

class OrderAmounts {
  const OrderAmounts({
    required this.subtotal,
    required this.deliveryFee,
    required this.discount,
    required this.gstTotal,
    required this.grandTotal,
  });

  factory OrderAmounts.fromJson(Map<String, dynamic> json) => OrderAmounts(
        subtotal: (json["subtotal"] as num).toInt(),
        deliveryFee: (json["deliveryFee"] as num).toInt(),
        discount: (json["discount"] as num).toInt(),
        gstTotal: (json["gstTotal"] as num).toInt(),
        grandTotal: (json["grandTotal"] as num).toInt(),
      );

  final Paise subtotal;
  final Paise deliveryFee;
  final Paise discount;
  final Paise gstTotal;
  final Paise grandTotal;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["subtotal"] = subtotal;
    json["deliveryFee"] = deliveryFee;
    json["discount"] = discount;
    json["gstTotal"] = gstTotal;
    json["grandTotal"] = grandTotal;
    return json;
  }
}

/// pending_payment -> confirmed -> packed -> shipped -> out_for_delivery ->
/// delivered, plus cancelled / returned / refunded. Stock is decremented in the
/// same transaction as pending_payment -> confirmed.
enum OrderStatus {
  pendingPayment("pending_payment"),
  confirmed("confirmed"),
  packed("packed"),
  shipped("shipped"),
  outForDelivery("out_for_delivery"),
  delivered("delivered"),
  cancelled("cancelled"),
  returned("returned"),
  refunded("refunded");

  const OrderStatus(this.wire);

  /// The value that travels on the wire. Never switch on `name`.
  final String wire;

  static OrderStatus fromWire(String value) {
    for (final OrderStatus member in values) {
      if (member.wire == value) return member;
    }
    throw ArgumentError.value(value, 'value', 'Unknown OrderStatus');
  }
}

class OrderTimelineEntry {
  const OrderTimelineEntry({
    required this.status,
    required this.at,
    this.note,
  });

  factory OrderTimelineEntry.fromJson(Map<String, dynamic> json) => OrderTimelineEntry(
        status: OrderStatus.fromWire(json["status"] as String),
        at: json["at"] as String,
        note: json["note"] == null ? null : json["note"] as String,
      );

  final OrderStatus status;
  final String at;
  final String? note;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["status"] = status.wire;
    json["at"] = at;
    if (note != null) json["note"] = note!;
    return json;
  }
}

class OrderDelivery {
  const OrderDelivery({
    this.partner,
    this.awb,
    this.trackingUrl,
    this.estimatedAt,
    this.deliveredAt,
  });

  factory OrderDelivery.fromJson(Map<String, dynamic> json) => OrderDelivery(
        partner: json["partner"] == null ? null : json["partner"] as String,
        awb: json["awb"] == null ? null : json["awb"] as String,
        trackingUrl: json["trackingUrl"] == null ? null : json["trackingUrl"] as String,
        estimatedAt: json["estimatedAt"] == null ? null : json["estimatedAt"] as String,
        deliveredAt: json["deliveredAt"] == null ? null : json["deliveredAt"] as String,
      );

  final String? partner;
  final String? awb;
  final String? trackingUrl;
  final String? estimatedAt;
  final String? deliveredAt;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    if (partner != null) json["partner"] = partner!;
    if (awb != null) json["awb"] = awb!;
    if (trackingUrl != null) json["trackingUrl"] = trackingUrl!;
    if (estimatedAt != null) json["estimatedAt"] = estimatedAt!;
    if (deliveredAt != null) json["deliveredAt"] = deliveredAt!;
    return json;
  }
}

class Order {
  const Order({
    required this.id,
    required this.orderNumber,
    required this.userId,
    this.prescriptionId,
    required this.items,
    required this.address,
    required this.amounts,
    this.paymentId,
    required this.status,
    required this.timeline,
    this.delivery,
    this.invoiceUrl,
    required this.createdAt,
  });

  factory Order.fromJson(Map<String, dynamic> json) => Order(
        id: json["id"] as String,
        orderNumber: json["orderNumber"] as String,
        userId: json["userId"] as String,
        prescriptionId: json["prescriptionId"] == null ? null : json["prescriptionId"] as String,
        items: (json["items"] as List<dynamic>).map((dynamic e) => OrderItem.fromJson(e as Map<String, dynamic>)).toList(),
        address: OrderAddress.fromJson(json["address"] as Map<String, dynamic>),
        amounts: OrderAmounts.fromJson(json["amounts"] as Map<String, dynamic>),
        paymentId: json["paymentId"] == null ? null : json["paymentId"] as String,
        status: OrderStatus.fromWire(json["status"] as String),
        timeline: (json["timeline"] as List<dynamic>).map((dynamic e) => OrderTimelineEntry.fromJson(e as Map<String, dynamic>)).toList(),
        delivery: json["delivery"] == null ? null : OrderDelivery.fromJson(json["delivery"] as Map<String, dynamic>),
        invoiceUrl: json["invoiceUrl"] == null ? null : json["invoiceUrl"] as String,
        createdAt: json["createdAt"] as String,
      );

  final ObjectId id;
  /// Human-quotable, e.g. DG-2026-000123.
  final String orderNumber;
  final ObjectId userId;
  final ObjectId? prescriptionId;
  final List<OrderItem> items;
  final OrderAddress address;
  final OrderAmounts amounts;
  final ObjectId? paymentId;
  final OrderStatus status;
  final List<OrderTimelineEntry> timeline;
  final OrderDelivery? delivery;
  final String? invoiceUrl;
  final String createdAt;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["id"] = id;
    json["orderNumber"] = orderNumber;
    json["userId"] = userId;
    if (prescriptionId != null) json["prescriptionId"] = prescriptionId!;
    json["items"] = items.map((OrderItem e) => e.toJson()).toList();
    json["address"] = address.toJson();
    json["amounts"] = amounts.toJson();
    if (paymentId != null) json["paymentId"] = paymentId!;
    json["status"] = status.wire;
    json["timeline"] = timeline.map((OrderTimelineEntry e) => e.toJson()).toList();
    if (delivery != null) json["delivery"] = delivery!.toJson();
    if (invoiceUrl != null) json["invoiceUrl"] = invoiceUrl!;
    json["createdAt"] = createdAt;
    return json;
  }
}

enum NotificationChannel {
  push("push"),
  sms("sms"),
  email("email"),
  inapp("inapp");

  const NotificationChannel(this.wire);

  /// The value that travels on the wire. Never switch on `name`.
  final String wire;

  static NotificationChannel fromWire(String value) {
    for (final NotificationChannel member in values) {
      if (member.wire == value) return member;
    }
    throw ArgumentError.value(value, 'value', 'Unknown NotificationChannel');
  }
}

enum NotificationChannelStatus {
  queued("queued"),
  sent("sent"),
  failed("failed");

  const NotificationChannelStatus(this.wire);

  /// The value that travels on the wire. Never switch on `name`.
  final String wire;

  static NotificationChannelStatus fromWire(String value) {
    for (final NotificationChannelStatus member in values) {
      if (member.wire == value) return member;
    }
    throw ArgumentError.value(value, 'value', 'Unknown NotificationChannelStatus');
  }
}

class NotificationChannelState {
  const NotificationChannelState({
    required this.channel,
    required this.status,
    this.sentAt,
  });

  factory NotificationChannelState.fromJson(Map<String, dynamic> json) => NotificationChannelState(
        channel: NotificationChannel.fromWire(json["channel"] as String),
        status: NotificationChannelStatus.fromWire(json["status"] as String),
        sentAt: json["sentAt"] == null ? null : json["sentAt"] as String,
      );

  final NotificationChannel channel;
  final NotificationChannelStatus status;
  final String? sentAt;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["channel"] = channel.wire;
    json["status"] = status.wire;
    if (sentAt != null) json["sentAt"] = sentAt!;
    return json;
  }
}

class Notification {
  const Notification({
    required this.id,
    required this.type,
    required this.title,
    required this.body,
    this.data,
    this.channels,
    this.readAt,
    required this.createdAt,
  });

  factory Notification.fromJson(Map<String, dynamic> json) => Notification(
        id: json["id"] as String,
        type: json["type"] as String,
        title: json["title"] as String,
        body: json["body"] as String,
        data: json["data"] == null ? null : Map<String, dynamic>.from(json["data"] as Map),
        channels: json["channels"] == null ? null : (json["channels"] as List<dynamic>).map((dynamic e) => NotificationChannelState.fromJson(e as Map<String, dynamic>)).toList(),
        readAt: json["readAt"] == null ? null : json["readAt"] as String,
        createdAt: json["createdAt"] as String,
      );

  final ObjectId id;
  /// Open string, not an enum — v2 features (medicine reminders, health tips)
  /// become new type values rather than new infrastructure.
  final String type;
  final String title;
  final String body;
  /// Deep-link payload.
  final Map<String, dynamic>? data;
  final List<NotificationChannelState>? channels;
  final String? readAt;
  final String createdAt;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["id"] = id;
    json["type"] = type;
    json["title"] = title;
    json["body"] = body;
    if (data != null) json["data"] = data!;
    if (channels != null) json["channels"] = channels!.map((NotificationChannelState e) => e.toJson()).toList();
    if (readAt != null) json["readAt"] = readAt!;
    json["createdAt"] = createdAt;
    return json;
  }
}

enum MedicineReminderSource {
  prescription("prescription"),
  standalone("standalone");

  const MedicineReminderSource(this.wire);

  /// The value that travels on the wire. Never switch on `name`.
  final String wire;

  static MedicineReminderSource fromWire(String value) {
    for (final MedicineReminderSource member in values) {
      if (member.wire == value) return member;
    }
    throw ArgumentError.value(value, 'value', 'Unknown MedicineReminderSource');
  }
}

/// Copied from `prescription.medicines[medicineIndex]` at creation, or typed by the
/// patient for a standalone reminder.
///
/// A denormalised copy, and permitted as an **immutable snapshot** (docs/data-model
/// rule): a prescription can never be edited, so the source of these fields cannot
/// drift away from the copy. It also means dose history stays readable after the
/// prescription it came from has been superseded.
class ReminderSnapshot {
  const ReminderSnapshot({
    required this.medicineName,
    this.dosage,
    this.anupana,
    this.form,
  });

  factory ReminderSnapshot.fromJson(Map<String, dynamic> json) => ReminderSnapshot(
        medicineName: json["medicineName"] as String,
        dosage: json["dosage"] == null ? null : json["dosage"] as String,
        anupana: json["anupana"] == null ? null : json["anupana"] as String,
        form: json["form"] == null ? null : ProductForm.fromWire(json["form"] as String),
      );

  final String medicineName;
  final String? dosage;
  /// The vehicle it is taken with — warm water, honey, ghee.
  final String? anupana;
  final ProductForm? form;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["medicineName"] = medicineName;
    if (dosage != null) json["dosage"] = dosage!;
    if (anupana != null) json["anupana"] = anupana!;
    if (form != null) json["form"] = form!.wire;
    return json;
  }
}

/// active -> paused -> active, and either may end at completed or cancelled.
/// `completed` is written by the server when the course runs past `endsOn`;
/// `cancelled` is the patient stopping it. Both are terminal — dose history is
/// anchored to the reminder that produced it, so reviving one would extend a course
/// whose adherence has already been reported.
enum ReminderStatus {
  active("active"),
  paused("paused"),
  completed("completed"),
  cancelled("cancelled");

  const ReminderStatus(this.wire);

  /// The value that travels on the wire. Never switch on `name`.
  final String wire;

  static ReminderStatus fromWire(String value) {
    for (final ReminderStatus member in values) {
      if (member.wire == value) return member;
    }
    throw ArgumentError.value(value, 'value', 'Unknown ReminderStatus');
  }
}

class MedicineReminder {
  const MedicineReminder({
    required this.id,
    required this.source,
    this.prescriptionId,
    this.medicineIndex,
    required this.snapshot,
    required this.times,
    required this.timezone,
    required this.daysOfWeek,
    required this.startsOn,
    this.endsOn,
    required this.status,
    this.nextDueAt,
    required this.prescriptionSuperseded,
    required this.createdAt,
  });

  factory MedicineReminder.fromJson(Map<String, dynamic> json) => MedicineReminder(
        id: json["id"] as String,
        source: MedicineReminderSource.fromWire(json["source"] as String),
        prescriptionId: json["prescriptionId"] == null ? null : json["prescriptionId"] as String,
        medicineIndex: json["medicineIndex"] == null ? null : (json["medicineIndex"] as num).toInt(),
        snapshot: ReminderSnapshot.fromJson(json["snapshot"] as Map<String, dynamic>),
        times: (json["times"] as List<dynamic>).map((dynamic e) => e as String).toList(),
        timezone: json["timezone"] as String,
        daysOfWeek: (json["daysOfWeek"] as List<dynamic>).map((dynamic e) => (e as num).toInt()).toList(),
        startsOn: json["startsOn"] as String,
        endsOn: json["endsOn"] == null ? null : json["endsOn"] as String,
        status: ReminderStatus.fromWire(json["status"] as String),
        nextDueAt: json["nextDueAt"] == null ? null : json["nextDueAt"] as String,
        prescriptionSuperseded: json["prescriptionSuperseded"] as bool,
        createdAt: json["createdAt"] as String,
      );

  final ObjectId id;
  final MedicineReminderSource source;
  final ObjectId? prescriptionId;
  final int? medicineIndex;
  final ReminderSnapshot snapshot;
  /// Wall-clock times in `timezone`, sorted and deduplicated. Stored as `HH:mm`
  /// rather than as instants because a course is anchored to a clock, not to a
  /// moment — the 09:00 dose is 09:00 on every day of the course.
  final List<String> times;
  /// IANA zone. Defaults from the patient's profile at creation and is
  /// independently editable afterwards: changing a profile timezone does not
  /// silently shift every dose of a course already under way.
  final String timezone;
  /// 0 is Sunday. Empty means every day.
  final List<int> daysOfWeek;
  final String startsOn;
  final String? endsOn;
  final ReminderStatus status;
  /// The next instant a dose falls due, in UTC. Derived from the schedule and
  /// maintained by the server; null while paused or once finished.
  final String? nextDueAt;
  /// True when the prescription this reminder was built from has been replaced by
  /// a correction. The reminder is **not** stopped automatically — it is about a
  /// medicine, and silently ending somebody's course because their Vaidya fixed a
  /// typo is the wrong failure. The client shows a banner asking them to check.
  final bool prescriptionSuperseded;
  final String createdAt;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["id"] = id;
    json["source"] = source.wire;
    if (prescriptionId != null) json["prescriptionId"] = prescriptionId!;
    if (medicineIndex != null) json["medicineIndex"] = medicineIndex!;
    json["snapshot"] = snapshot.toJson();
    json["times"] = times.map((String e) => e).toList();
    json["timezone"] = timezone;
    json["daysOfWeek"] = daysOfWeek.map((int e) => e).toList();
    json["startsOn"] = startsOn;
    if (endsOn != null) json["endsOn"] = endsOn!;
    json["status"] = status.wire;
    if (nextDueAt != null) json["nextDueAt"] = nextDueAt!;
    json["prescriptionSuperseded"] = prescriptionSuperseded;
    json["createdAt"] = createdAt;
    return json;
  }
}

/// pending -> taken | skipped | missed, and missed -> taken | skipped so a dose that
/// was taken without being tapped can be corrected. `taken` and `skipped` are final.
enum DoseStatus {
  pending("pending"),
  taken("taken"),
  skipped("skipped"),
  missed("missed");

  const DoseStatus(this.wire);

  /// The value that travels on the wire. Never switch on `name`.
  final String wire;

  static DoseStatus fromWire(String value) {
    for (final DoseStatus member in values) {
      if (member.wire == value) return member;
    }
    throw ArgumentError.value(value, 'value', 'Unknown DoseStatus');
  }
}

class DoseLog {
  const DoseLog({
    required this.id,
    required this.reminderId,
    required this.medicineName,
    required this.dueAt,
    required this.localDate,
    required this.localTime,
    required this.timezone,
    required this.status,
    this.actedAt,
  });

  factory DoseLog.fromJson(Map<String, dynamic> json) => DoseLog(
        id: json["id"] as String,
        reminderId: json["reminderId"] as String,
        medicineName: json["medicineName"] as String,
        dueAt: json["dueAt"] as String,
        localDate: json["localDate"] as String,
        localTime: json["localTime"] as String,
        timezone: json["timezone"] as String,
        status: DoseStatus.fromWire(json["status"] as String),
        actedAt: json["actedAt"] == null ? null : json["actedAt"] as String,
      );

  final ObjectId id;
  final ObjectId reminderId;
  /// Snapshotted, so history stays readable after a reminder ends.
  final String medicineName;
  final String dueAt;
  final String localDate;
  final String localTime;
  final String timezone;
  final DoseStatus status;
  final String? actedAt;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["id"] = id;
    json["reminderId"] = reminderId;
    json["medicineName"] = medicineName;
    json["dueAt"] = dueAt;
    json["localDate"] = localDate;
    json["localTime"] = localTime;
    json["timezone"] = timezone;
    json["status"] = status.wire;
    if (actedAt != null) json["actedAt"] = actedAt!;
    return json;
  }
}

/// The whole of what is held about one person.
///
/// Every section is the **same shape the app already shows** — a `Consultation`
/// here is the `Consultation` the patient sees in their history, not a dump of the
/// stored document. That is deliberate: an export built from raw collections drifts
/// the moment a field is added, and a raw dump leaks internal fields the patient
/// cannot interpret and we did not intend to publish.
class DataExport {
  const DataExport({
    required this.generatedAt,
    required this.retentionNotice,
    required this.profile,
    required this.addresses,
    required this.consent,
    required this.consultations,
    required this.prescriptions,
    required this.reports,
    required this.orders,
    required this.notifications,
    required this.medicineReminders,
    required this.doses,
    required this.files,
  });

  factory DataExport.fromJson(Map<String, dynamic> json) => DataExport(
        generatedAt: json["generatedAt"] as String,
        retentionNotice: json["retentionNotice"] as String,
        profile: User.fromJson(json["profile"] as Map<String, dynamic>),
        addresses: (json["addresses"] as List<dynamic>).map((dynamic e) => Address.fromJson(e as Map<String, dynamic>)).toList(),
        consent: ConsentRecord.fromJson(json["consent"] as Map<String, dynamic>),
        consultations: (json["consultations"] as List<dynamic>).map((dynamic e) => Consultation.fromJson(e as Map<String, dynamic>)).toList(),
        prescriptions: (json["prescriptions"] as List<dynamic>).map((dynamic e) => Prescription.fromJson(e as Map<String, dynamic>)).toList(),
        reports: (json["reports"] as List<dynamic>).map((dynamic e) => MedicalReport.fromJson(e as Map<String, dynamic>)).toList(),
        orders: (json["orders"] as List<dynamic>).map((dynamic e) => Order.fromJson(e as Map<String, dynamic>)).toList(),
        notifications: (json["notifications"] as List<dynamic>).map((dynamic e) => Notification.fromJson(e as Map<String, dynamic>)).toList(),
        medicineReminders: (json["medicineReminders"] as List<dynamic>).map((dynamic e) => MedicineReminder.fromJson(e as Map<String, dynamic>)).toList(),
        doses: (json["doses"] as List<dynamic>).map((dynamic e) => DoseLog.fromJson(e as Map<String, dynamic>)).toList(),
        files: (json["files"] as List<dynamic>).map((dynamic e) => DataExportFile.fromJson(e as Map<String, dynamic>)).toList(),
      );

  final String generatedAt;
  final String retentionNotice;
  final User profile;
  final List<Address> addresses;
  final ConsentRecord consent;
  final List<Consultation> consultations;
  final List<Prescription> prescriptions;
  final List<MedicalReport> reports;
  final List<Order> orders;
  final List<Notification> notifications;
  final List<MedicineReminder> medicineReminders;
  final List<DoseLog> doses;
  final List<DataExportFile> files;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["generatedAt"] = generatedAt;
    json["retentionNotice"] = retentionNotice;
    json["profile"] = profile.toJson();
    json["addresses"] = addresses.map((Address e) => e.toJson()).toList();
    json["consent"] = consent.toJson();
    json["consultations"] = consultations.map((Consultation e) => e.toJson()).toList();
    json["prescriptions"] = prescriptions.map((Prescription e) => e.toJson()).toList();
    json["reports"] = reports.map((MedicalReport e) => e.toJson()).toList();
    json["orders"] = orders.map((Order e) => e.toJson()).toList();
    json["notifications"] = notifications.map((Notification e) => e.toJson()).toList();
    json["medicineReminders"] = medicineReminders.map((MedicineReminder e) => e.toJson()).toList();
    json["doses"] = doses.map((DoseLog e) => e.toJson()).toList();
    json["files"] = files.map((DataExportFile e) => e.toJson()).toList();
    return json;
  }
}

class ErrorDetail {
  const ErrorDetail({
    required this.code,
    required this.message,
    this.details,
  });

  factory ErrorDetail.fromJson(Map<String, dynamic> json) => ErrorDetail(
        code: json["code"] as String,
        message: json["message"] as String,
        details: json["details"] == null ? null : Map<String, dynamic>.from(json["details"] as Map),
      );

  /// Stable SNAKE_CASE code. Part of the contract.
  final String code;
  /// Human-readable. Never switch on this.
  final String message;
  final Map<String, dynamic>? details;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["code"] = code;
    json["message"] = message;
    if (details != null) json["details"] = details!;
    return json;
  }
}

class ErrorEnvelope {
  const ErrorEnvelope({
    required this.error,
  });

  factory ErrorEnvelope.fromJson(Map<String, dynamic> json) => ErrorEnvelope(
        error: ErrorDetail.fromJson(json["error"] as Map<String, dynamic>),
      );

  final ErrorDetail error;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["error"] = error.toJson();
    return json;
  }
}

class Acknowledgement {
  const Acknowledgement({
    required this.ok,
  });

  factory Acknowledgement.fromJson(Map<String, dynamic> json) => Acknowledgement(
        ok: json["ok"] as bool,
      );

  final bool ok;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["ok"] = ok;
    return json;
  }
}

class CountResponse {
  const CountResponse({
    required this.count,
  });

  factory CountResponse.fromJson(Map<String, dynamic> json) => CountResponse(
        count: (json["count"] as num).toInt(),
      );

  final int count;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["count"] = count;
    return json;
  }
}

class SignedUrl {
  const SignedUrl({
    required this.url,
    required this.expiresAt,
  });

  factory SignedUrl.fromJson(Map<String, dynamic> json) => SignedUrl(
        url: json["url"] as String,
        expiresAt: json["expiresAt"] as String,
      );

  final String url;
  final String expiresAt;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["url"] = url;
    json["expiresAt"] = expiresAt;
    return json;
  }
}

class PaginationMeta {
  const PaginationMeta({
    required this.page,
    required this.limit,
    required this.total,
  });

  factory PaginationMeta.fromJson(Map<String, dynamic> json) => PaginationMeta(
        page: (json["page"] as num).toInt(),
        limit: (json["limit"] as num).toInt(),
        total: (json["total"] as num).toInt(),
      );

  final int page;
  final int limit;
  final int total;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["page"] = page;
    json["limit"] = limit;
    json["total"] = total;
    return json;
  }
}

enum HealthStatus {
  ok("ok"),
  degraded("degraded");

  const HealthStatus(this.wire);

  /// The value that travels on the wire. Never switch on `name`.
  final String wire;

  static HealthStatus fromWire(String value) {
    for (final HealthStatus member in values) {
      if (member.wire == value) return member;
    }
    throw ArgumentError.value(value, 'value', 'Unknown HealthStatus');
  }
}

enum DependencyStatus {
  connected("connected"),
  disconnected("disconnected");

  const DependencyStatus(this.wire);

  /// The value that travels on the wire. Never switch on `name`.
  final String wire;

  static DependencyStatus fromWire(String value) {
    for (final DependencyStatus member in values) {
      if (member.wire == value) return member;
    }
    throw ArgumentError.value(value, 'value', 'Unknown DependencyStatus');
  }
}

class HealthReport {
  const HealthReport({
    required this.status,
    required this.mongo,
    required this.redis,
    required this.version,
  });

  factory HealthReport.fromJson(Map<String, dynamic> json) => HealthReport(
        status: HealthStatus.fromWire(json["status"] as String),
        mongo: DependencyStatus.fromWire(json["mongo"] as String),
        redis: DependencyStatus.fromWire(json["redis"] as String),
        version: json["version"] as String,
      );

  final HealthStatus status;
  final DependencyStatus mongo;
  final DependencyStatus redis;
  final String version;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["status"] = status.wire;
    json["mongo"] = mongo.wire;
    json["redis"] = redis.wire;
    json["version"] = version;
    return json;
  }
}

enum DevicePlatform {
  ios("ios"),
  android("android"),
  web("web");

  const DevicePlatform(this.wire);

  /// The value that travels on the wire. Never switch on `name`.
  final String wire;

  static DevicePlatform fromWire(String value) {
    for (final DevicePlatform member in values) {
      if (member.wire == value) return member;
    }
    throw ArgumentError.value(value, 'value', 'Unknown DevicePlatform');
  }
}

enum VerificationStatus {
  pending("pending"),
  verified("verified"),
  rejected("rejected");

  const VerificationStatus(this.wire);

  /// The value that travels on the wire. Never switch on `name`.
  final String wire;

  static VerificationStatus fromWire(String value) {
    for (final VerificationStatus member in values) {
      if (member.wire == value) return member;
    }
    throw ArgumentError.value(value, 'value', 'Unknown VerificationStatus');
  }
}

enum PresenceStatus {
  available("available"),
  busy("busy"),
  offline("offline");

  const PresenceStatus(this.wire);

  /// The value that travels on the wire. Never switch on `name`.
  final String wire;

  static PresenceStatus fromWire(String value) {
    for (final PresenceStatus member in values) {
      if (member.wire == value) return member;
    }
    throw ArgumentError.value(value, 'value', 'Unknown PresenceStatus');
  }
}

enum FollowUpPlanStatus {
  active("active"),
  exhausted("exhausted"),
  expired("expired");

  const FollowUpPlanStatus(this.wire);

  /// The value that travels on the wire. Never switch on `name`.
  final String wire;

  static FollowUpPlanStatus fromWire(String value) {
    for (final FollowUpPlanStatus member in values) {
      if (member.wire == value) return member;
    }
    throw ArgumentError.value(value, 'value', 'Unknown FollowUpPlanStatus');
  }
}

/// What a client may assert. Deliberately narrower than `DoseStatus`: only the
/// server marks a dose `missed`, and nothing returns one to `pending`.
enum DoseLogAction {
  taken("taken"),
  skipped("skipped");

  const DoseLogAction(this.wire);

  /// The value that travels on the wire. Never switch on `name`.
  final String wire;

  static DoseLogAction fromWire(String value) {
    for (final DoseLogAction member in values) {
      if (member.wire == value) return member;
    }
    throw ArgumentError.value(value, 'value', 'Unknown DoseLogAction');
  }
}

enum ProductCategory {
  classical("classical"),
  patent("patent"),
  rasaushadha("rasaushadha"),
  organic("organic"),
  wellness("wellness");

  const ProductCategory(this.wire);

  /// The value that travels on the wire. Never switch on `name`.
  final String wire;

  static ProductCategory fromWire(String value) {
    for (final ProductCategory member in values) {
      if (member.wire == value) return member;
    }
    throw ArgumentError.value(value, 'value', 'Unknown ProductCategory');
  }
}

/// Only ever moves on a verified Razorpay webhook (CLAUDE.md rule 4). The
/// client's success callback updates the UI, never the database.
enum PaymentStatus {
  created("created"),
  captured("captured"),
  failed("failed"),
  refunded("refunded"),
  partiallyRefunded("partially_refunded");

  const PaymentStatus(this.wire);

  /// The value that travels on the wire. Never switch on `name`.
  final String wire;

  static PaymentStatus fromWire(String value) {
    for (final PaymentStatus member in values) {
      if (member.wire == value) return member;
    }
    throw ArgumentError.value(value, 'value', 'Unknown PaymentStatus');
  }
}

enum PaymentPurpose {
  consultation("consultation"),
  order("order");

  const PaymentPurpose(this.wire);

  /// The value that travels on the wire. Never switch on `name`.
  final String wire;

  static PaymentPurpose fromWire(String value) {
    for (final PaymentPurpose member in values) {
      if (member.wire == value) return member;
    }
    throw ArgumentError.value(value, 'value', 'Unknown PaymentPurpose');
  }
}

/// What `POST /payments/order` will actually create an order for.
///
/// Deliberately narrower than `PaymentPurpose`, which describes a payment that
/// already exists and legitimately has both values. A store order gets its
/// Razorpay order from `POST /checkout/order`, together with the stock
/// reservation that has to happen at the same moment — so `order` was never a
/// thing this endpoint could do, and it answered 501 to anybody who tried. A
/// contract that advertises an option the server refuses is a contract that
/// lies; the honest fix is to stop advertising it.
enum ConsultationPaymentPurpose {
  consultation("consultation");

  const ConsultationPaymentPurpose(this.wire);

  /// The value that travels on the wire. Never switch on `name`.
  final String wire;

  static ConsultationPaymentPurpose fromWire(String value) {
    for (final ConsultationPaymentPurpose member in values) {
      if (member.wire == value) return member;
    }
    throw ArgumentError.value(value, 'value', 'Unknown ConsultationPaymentPurpose');
  }
}

enum RefundStatus {
  pending("pending"),
  processed("processed"),
  failed("failed");

  const RefundStatus(this.wire);

  /// The value that travels on the wire. Never switch on `name`.
  final String wire;

  static RefundStatus fromWire(String value) {
    for (final RefundStatus member in values) {
      if (member.wire == value) return member;
    }
    throw ArgumentError.value(value, 'value', 'Unknown RefundStatus');
  }
}

enum RefundReason {
  videoFailure("video_failure"),
  doctorNoShow("doctor_no_show"),
  cancelled("cancelled"),
  orderReturned("order_returned"),
  manual("manual");

  const RefundReason(this.wire);

  /// The value that travels on the wire. Never switch on `name`.
  final String wire;

  static RefundReason fromWire(String value) {
    for (final RefundReason member in values) {
      if (member.wire == value) return member;
    }
    throw ArgumentError.value(value, 'value', 'Unknown RefundReason');
  }
}

enum ReviewStatus {
  pending("pending"),
  approved("approved"),
  rejected("rejected");

  const ReviewStatus(this.wire);

  /// The value that travels on the wire. Never switch on `name`.
  final String wire;

  static ReviewStatus fromWire(String value) {
    for (final ReviewStatus member in values) {
      if (member.wire == value) return member;
    }
    throw ArgumentError.value(value, 'value', 'Unknown ReviewStatus');
  }
}

enum DoctorSort {
  rating("rating"),
  feeAsc("fee_asc"),
  feeDesc("fee_desc"),
  experience("experience");

  const DoctorSort(this.wire);

  /// The value that travels on the wire. Never switch on `name`.
  final String wire;

  static DoctorSort fromWire(String value) {
    for (final DoctorSort member in values) {
      if (member.wire == value) return member;
    }
    throw ArgumentError.value(value, 'value', 'Unknown DoctorSort');
  }
}

enum ProductSort {
  relevance("relevance"),
  priceAsc("price_asc"),
  priceDesc("price_desc"),
  newest("newest"),
  rating("rating");

  const ProductSort(this.wire);

  /// The value that travels on the wire. Never switch on `name`.
  final String wire;

  static ProductSort fromWire(String value) {
    for (final ProductSort member in values) {
      if (member.wire == value) return member;
    }
    throw ArgumentError.value(value, 'value', 'Unknown ProductSort');
  }
}

enum AnalyticsMetric {
  revenue("revenue"),
  consultations("consultations"),
  products("products"),
  doctors("doctors");

  const AnalyticsMetric(this.wire);

  /// The value that travels on the wire. Never switch on `name`.
  final String wire;

  static AnalyticsMetric fromWire(String value) {
    for (final AnalyticsMetric member in values) {
      if (member.wire == value) return member;
    }
    throw ArgumentError.value(value, 'value', 'Unknown AnalyticsMetric');
  }
}

enum RazorpayEventType {
  paymentCaptured("payment.captured"),
  paymentFailed("payment.failed"),
  refundProcessed("refund.processed");

  const RazorpayEventType(this.wire);

  /// The value that travels on the wire. Never switch on `name`.
  final String wire;

  static RazorpayEventType fromWire(String value) {
    for (final RazorpayEventType member in values) {
      if (member.wire == value) return member;
    }
    throw ArgumentError.value(value, 'value', 'Unknown RazorpayEventType');
  }
}

class AddressInput {
  const AddressInput({
    required this.label,
    required this.line1,
    this.line2,
    required this.city,
    required this.state,
    required this.pincode,
    this.isDefault,
  });

  factory AddressInput.fromJson(Map<String, dynamic> json) => AddressInput(
        label: json["label"] as String,
        line1: json["line1"] as String,
        line2: json["line2"] == null ? null : json["line2"] as String,
        city: json["city"] as String,
        state: json["state"] as String,
        pincode: json["pincode"] as String,
        isDefault: json["isDefault"] == null ? null : json["isDefault"] as bool,
      );

  final String label;
  final String line1;
  final String? line2;
  final String city;
  final String state;
  final String pincode;
  final bool? isDefault;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["label"] = label;
    json["line1"] = line1;
    if (line2 != null) json["line2"] = line2!;
    json["city"] = city;
    json["state"] = state;
    json["pincode"] = pincode;
    if (isDefault != null) json["isDefault"] = isDefault!;
    return json;
  }
}

class AddressList {
  const AddressList({
    required this.data,
  });

  factory AddressList.fromJson(Map<String, dynamic> json) => AddressList(
        data: (json["data"] as List<dynamic>).map((dynamic e) => Address.fromJson(e as Map<String, dynamic>)).toList(),
      );

  final List<Address> data;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["data"] = data.map((Address e) => e.toJson()).toList();
    return json;
  }
}

class DoctorRating {
  const DoctorRating({
    required this.average,
    required this.count,
  });

  factory DoctorRating.fromJson(Map<String, dynamic> json) => DoctorRating(
        average: (json["average"] as num).toDouble(),
        count: (json["count"] as num).toInt(),
      );

  final double average;
  final int count;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["average"] = average;
    json["count"] = count;
    return json;
  }
}

class DoctorProfile {
  const DoctorProfile({
    required this.id,
    required this.userId,
    required this.name,
    required this.registrationNumber,
    required this.registrationCouncil,
    required this.qualifications,
    required this.specialisations,
    required this.languages,
    required this.experienceYears,
    this.bio,
    this.photoUrl,
    this.city,
    this.state,
    required this.consultationFee,
    this.slotMinutes,
    required this.verificationStatus,
    required this.rating,
    required this.isAcceptingPatients,
    this.presence,
    this.hasPendingChange,
  });

  factory DoctorProfile.fromJson(Map<String, dynamic> json) => DoctorProfile(
        id: json["id"] as String,
        userId: json["userId"] as String,
        name: json["name"] as String,
        registrationNumber: json["registrationNumber"] as String,
        registrationCouncil: json["registrationCouncil"] as String,
        qualifications: (json["qualifications"] as List<dynamic>).map((dynamic e) => e as String).toList(),
        specialisations: (json["specialisations"] as List<dynamic>).map((dynamic e) => e as String).toList(),
        languages: (json["languages"] as List<dynamic>).map((dynamic e) => e as String).toList(),
        experienceYears: (json["experienceYears"] as num).toInt(),
        bio: json["bio"] == null ? null : json["bio"] as String,
        photoUrl: json["photoUrl"] == null ? null : json["photoUrl"] as String,
        city: json["city"] == null ? null : json["city"] as String,
        state: json["state"] == null ? null : json["state"] as String,
        consultationFee: (json["consultationFee"] as num).toInt(),
        slotMinutes: json["slotMinutes"] == null ? null : (json["slotMinutes"] as num).toInt(),
        verificationStatus: VerificationStatus.fromWire(json["verificationStatus"] as String),
        rating: DoctorRating.fromJson(json["rating"] as Map<String, dynamic>),
        isAcceptingPatients: json["isAcceptingPatients"] as bool,
        presence: json["presence"] == null ? null : PresenceStatus.fromWire(json["presence"] as String),
        hasPendingChange: json["hasPendingChange"] == null ? null : json["hasPendingChange"] as bool,
      );

  final ObjectId id;
  final ObjectId userId;
  final String name;
  /// AYUSH council registration number. Must be visible to the patient before
  /// the consultation and printed on every prescription.
  final String registrationNumber;
  final String registrationCouncil;
  final List<String> qualifications;
  final List<String> specialisations;
  final List<String> languages;
  final int experienceYears;
  final String? bio;
  /// A short-TTL signed URL, minted per request. The stored value is an object
  /// key — the bucket is private, so a permanent link would either not work or
  /// would mean making the bucket public.
  final String? photoUrl;
  final String? city;
  final String? state;
  final Paise consultationFee;
  /// Length of one consultation slot. 60 unless set otherwise.
  final int? slotMinutes;
  final VerificationStatus verificationStatus;
  final DoctorRating rating;
  final bool isAcceptingPatients;
  final PresenceStatus? presence;
  /// Whether a profile change is awaiting review. The values above are always the
  /// **approved** ones — a requested change never appears here, which is the
  /// whole point of the workflow.
  final bool? hasPendingChange;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["id"] = id;
    json["userId"] = userId;
    json["name"] = name;
    json["registrationNumber"] = registrationNumber;
    json["registrationCouncil"] = registrationCouncil;
    json["qualifications"] = qualifications.map((String e) => e).toList();
    json["specialisations"] = specialisations.map((String e) => e).toList();
    json["languages"] = languages.map((String e) => e).toList();
    json["experienceYears"] = experienceYears;
    if (bio != null) json["bio"] = bio!;
    if (photoUrl != null) json["photoUrl"] = photoUrl!;
    if (city != null) json["city"] = city!;
    if (state != null) json["state"] = state!;
    json["consultationFee"] = consultationFee;
    if (slotMinutes != null) json["slotMinutes"] = slotMinutes!;
    json["verificationStatus"] = verificationStatus.wire;
    json["rating"] = rating.toJson();
    json["isAcceptingPatients"] = isAcceptingPatients;
    if (presence != null) json["presence"] = presence!.wire;
    if (hasPendingChange != null) json["hasPendingChange"] = hasPendingChange!;
    return json;
  }
}

class CurrentUser {
  const CurrentUser({
    required this.user,
    this.doctorProfile,
  });

  factory CurrentUser.fromJson(Map<String, dynamic> json) => CurrentUser(
        user: User.fromJson(json["user"] as Map<String, dynamic>),
        doctorProfile: json["doctorProfile"] == null ? null : DoctorProfile.fromJson(json["doctorProfile"] as Map<String, dynamic>),
      );

  final User user;
  final DoctorProfile? doctorProfile;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["user"] = user.toJson();
    if (doctorProfile != null) json["doctorProfile"] = doctorProfile!.toJson();
    return json;
  }
}

class UpdateProfileRequest {
  const UpdateProfileRequest({
    this.name,
    this.email,
    this.gender,
    this.dateOfBirth,
    this.preferredLanguage,
    this.timezone,
    this.occupation,
    this.allergies,
  });

  factory UpdateProfileRequest.fromJson(Map<String, dynamic> json) => UpdateProfileRequest(
        name: json["name"] == null ? null : json["name"] as String,
        email: json["email"] == null ? null : json["email"] as String,
        gender: json["gender"] == null ? null : Gender.fromWire(json["gender"] as String),
        dateOfBirth: json["dateOfBirth"] == null ? null : json["dateOfBirth"] as String,
        preferredLanguage: json["preferredLanguage"] == null ? null : json["preferredLanguage"] as String,
        timezone: json["timezone"] == null ? null : json["timezone"] as String,
        occupation: json["occupation"] == null ? null : json["occupation"] as String,
        allergies: json["allergies"] == null ? null : (json["allergies"] as List<dynamic>).map((dynamic e) => e as String).toList(),
      );

  final String? name;
  final String? email;
  final Gender? gender;
  final String? dateOfBirth;
  final String? preferredLanguage;
  final String? timezone;
  final String? occupation;
  final List<String>? allergies;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    if (name != null) json["name"] = name!;
    if (email != null) json["email"] = email!;
    if (gender != null) json["gender"] = gender!.wire;
    if (dateOfBirth != null) json["dateOfBirth"] = dateOfBirth!;
    if (preferredLanguage != null) json["preferredLanguage"] = preferredLanguage!;
    if (timezone != null) json["timezone"] = timezone!;
    if (occupation != null) json["occupation"] = occupation!;
    if (allergies != null) json["allergies"] = allergies!.map((String e) => e).toList();
    return json;
  }
}

class CreateSessionRequest {
  const CreateSessionRequest({
    required this.firebaseIdToken,
    this.consent,
  });

  factory CreateSessionRequest.fromJson(Map<String, dynamic> json) => CreateSessionRequest(
        firebaseIdToken: json["firebaseIdToken"] as String,
        consent: json["consent"] == null ? null : json["consent"] as bool,
      );

  final String firebaseIdToken;
  /// DPDP consent, required on first sign-in.
  final bool? consent;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["firebaseIdToken"] = firebaseIdToken;
    if (consent != null) json["consent"] = consent!;
    return json;
  }
}

class LoginRequest {
  const LoginRequest({
    required this.email,
    required this.password,
  });

  factory LoginRequest.fromJson(Map<String, dynamic> json) => LoginRequest(
        email: json["email"] as String,
        password: json["password"] as String,
      );

  final String email;
  final String password;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["email"] = email;
    json["password"] = password;
    return json;
  }
}

class RegisterRequest {
  const RegisterRequest({
    required this.email,
    required this.password,
    required this.consent,
  });

  factory RegisterRequest.fromJson(Map<String, dynamic> json) => RegisterRequest(
        email: json["email"] as String,
        password: json["password"] as String,
        consent: json["consent"] as bool,
      );

  final String email;
  final String password;
  /// DPDP consent, required at registration.
  final bool consent;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["email"] = email;
    json["password"] = password;
    json["consent"] = consent;
    return json;
  }
}

enum PayoutDetailsMethod {
  upi("upi"),
  bank("bank");

  const PayoutDetailsMethod(this.wire);

  /// The value that travels on the wire. Never switch on `name`.
  final String wire;

  static PayoutDetailsMethod fromWire(String value) {
    for (final PayoutDetailsMethod member in values) {
      if (member.wire == value) return member;
    }
    throw ArgumentError.value(value, 'value', 'Unknown PayoutDetailsMethod');
  }
}

/// Only what a manual transfer actually needs. No PAN, no cancelled cheque, no
/// statements — data nobody uses is data that can only leak.
class PayoutDetailsInput {
  const PayoutDetailsInput({
    required this.method,
    this.upiId,
    this.accountHolderName,
    this.accountNumber,
    this.ifsc,
    this.bankName,
  });

  factory PayoutDetailsInput.fromJson(Map<String, dynamic> json) => PayoutDetailsInput(
        method: PayoutDetailsMethod.fromWire(json["method"] as String),
        upiId: json["upiId"] == null ? null : json["upiId"] as String,
        accountHolderName: json["accountHolderName"] == null ? null : json["accountHolderName"] as String,
        accountNumber: json["accountNumber"] == null ? null : json["accountNumber"] as String,
        ifsc: json["ifsc"] == null ? null : json["ifsc"] as String,
        bankName: json["bankName"] == null ? null : json["bankName"] as String,
      );

  final PayoutDetailsMethod method;
  final String? upiId;
  final String? accountHolderName;
  final String? accountNumber;
  final String? ifsc;
  final String? bankName;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["method"] = method.wire;
    if (upiId != null) json["upiId"] = upiId!;
    if (accountHolderName != null) json["accountHolderName"] = accountHolderName!;
    if (accountNumber != null) json["accountNumber"] = accountNumber!;
    if (ifsc != null) json["ifsc"] = ifsc!;
    if (bankName != null) json["bankName"] = bankName!;
    return json;
  }
}

class DoctorDocumentInput {
  const DoctorDocumentInput({
    required this.objectKey,
    required this.fileName,
    required this.mimeType,
    required this.sizeBytes,
    this.label,
  });

  factory DoctorDocumentInput.fromJson(Map<String, dynamic> json) => DoctorDocumentInput(
        objectKey: json["objectKey"] as String,
        fileName: json["fileName"] as String,
        mimeType: json["mimeType"] as String,
        sizeBytes: (json["sizeBytes"] as num).toInt(),
        label: json["label"] == null ? null : json["label"] as String,
      );

  final String objectKey;
  final String fileName;
  final String mimeType;
  final int sizeBytes;
  final String? label;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["objectKey"] = objectKey;
    json["fileName"] = fileName;
    json["mimeType"] = mimeType;
    json["sizeBytes"] = sizeBytes;
    if (label != null) json["label"] = label!;
    return json;
  }
}

class RegisterDoctorRequest {
  const RegisterDoctorRequest({
    required this.email,
    required this.password,
    required this.consent,
    required this.name,
    required this.phone,
    this.qualifications,
    required this.specialisations,
    required this.languages,
    this.experienceYears,
    this.city,
    this.state,
    required this.consultationFee,
    this.bio,
    required this.payoutDetails,
    required this.termsAccepted,
    this.photoObjectKey,
    this.documents,
  });

  factory RegisterDoctorRequest.fromJson(Map<String, dynamic> json) => RegisterDoctorRequest(
        email: json["email"] as String,
        password: json["password"] as String,
        consent: json["consent"] as bool,
        name: json["name"] as String,
        phone: json["phone"] as String,
        qualifications: json["qualifications"] == null ? null : (json["qualifications"] as List<dynamic>).map((dynamic e) => e as String).toList(),
        specialisations: (json["specialisations"] as List<dynamic>).map((dynamic e) => e as String).toList(),
        languages: (json["languages"] as List<dynamic>).map((dynamic e) => e as String).toList(),
        experienceYears: json["experienceYears"] == null ? null : (json["experienceYears"] as num).toInt(),
        city: json["city"] == null ? null : json["city"] as String,
        state: json["state"] == null ? null : json["state"] as String,
        consultationFee: (json["consultationFee"] as num).toInt(),
        bio: json["bio"] == null ? null : json["bio"] as String,
        payoutDetails: PayoutDetailsInput.fromJson(json["payoutDetails"] as Map<String, dynamic>),
        termsAccepted: json["termsAccepted"] as bool,
        photoObjectKey: json["photoObjectKey"] == null ? null : json["photoObjectKey"] as String,
        documents: json["documents"] == null ? null : (json["documents"] as List<dynamic>).map((dynamic e) => DoctorDocumentInput.fromJson(e as Map<String, dynamic>)).toList(),
      );

  final String email;
  final String password;
  final bool consent;
  final String name;
  final String phone;
  final List<String>? qualifications;
  final List<String> specialisations;
  final List<String> languages;
  final int? experienceYears;
  final String? city;
  final String? state;
  final Paise consultationFee;
  /// Short practice bio shown on the public profile after verification.
  final String? bio;
  final PayoutDetailsInput payoutDetails;
  /// Agreement to the platform terms. Required alongside privacy consent.
  final bool termsAccepted;
  /// Profile photo — a private storage object key, or an absolute CDN URL under
  /// `dheergayush/doctor-photos`.
  final String? photoObjectKey;
  /// Verification papers (degree, ID). Stored under `dheergayush/doctor-documents` or the application storage prefix.
  final List<DoctorDocumentInput>? documents;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["email"] = email;
    json["password"] = password;
    json["consent"] = consent;
    json["name"] = name;
    json["phone"] = phone;
    if (qualifications != null) json["qualifications"] = qualifications!.map((String e) => e).toList();
    json["specialisations"] = specialisations.map((String e) => e).toList();
    json["languages"] = languages.map((String e) => e).toList();
    if (experienceYears != null) json["experienceYears"] = experienceYears!;
    if (city != null) json["city"] = city!;
    if (state != null) json["state"] = state!;
    json["consultationFee"] = consultationFee;
    if (bio != null) json["bio"] = bio!;
    json["payoutDetails"] = payoutDetails.toJson();
    json["termsAccepted"] = termsAccepted;
    if (photoObjectKey != null) json["photoObjectKey"] = photoObjectKey!;
    if (documents != null) json["documents"] = documents!.map((DoctorDocumentInput e) => e.toJson()).toList();
    return json;
  }
}

class RegisterDoctorResponse {
  const RegisterDoctorResponse({
    required this.user,
    required this.verificationStatus,
  });

  factory RegisterDoctorResponse.fromJson(Map<String, dynamic> json) => RegisterDoctorResponse(
        user: User.fromJson(json["user"] as Map<String, dynamic>),
        verificationStatus: VerificationStatus.fromWire(json["verificationStatus"] as String),
      );

  final User user;
  final VerificationStatus verificationStatus;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["user"] = user.toJson();
    json["verificationStatus"] = verificationStatus.wire;
    return json;
  }
}

class RefreshRequest {
  const RefreshRequest({
    required this.refreshToken,
  });

  factory RefreshRequest.fromJson(Map<String, dynamic> json) => RefreshRequest(
        refreshToken: json["refreshToken"] as String,
      );

  final String refreshToken;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["refreshToken"] = refreshToken;
    return json;
  }
}

class LogoutRequest {
  const LogoutRequest({
    this.refreshToken,
    this.deviceToken,
  });

  factory LogoutRequest.fromJson(Map<String, dynamic> json) => LogoutRequest(
        refreshToken: json["refreshToken"] == null ? null : json["refreshToken"] as String,
        deviceToken: json["deviceToken"] == null ? null : json["deviceToken"] as String,
      );

  final String? refreshToken;
  final String? deviceToken;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    if (refreshToken != null) json["refreshToken"] = refreshToken!;
    if (deviceToken != null) json["deviceToken"] = deviceToken!;
    return json;
  }
}

class SessionResponse {
  const SessionResponse({
    required this.accessToken,
    required this.refreshToken,
    required this.expiresIn,
    required this.user,
  });

  factory SessionResponse.fromJson(Map<String, dynamic> json) => SessionResponse(
        accessToken: json["accessToken"] as String,
        refreshToken: json["refreshToken"] as String,
        expiresIn: (json["expiresIn"] as num).toInt(),
        user: User.fromJson(json["user"] as Map<String, dynamic>),
      );

  final String accessToken;
  final String refreshToken;
  /// Access token lifetime in seconds. 15 minutes.
  final int expiresIn;
  final User user;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["accessToken"] = accessToken;
    json["refreshToken"] = refreshToken;
    json["expiresIn"] = expiresIn;
    json["user"] = user.toJson();
    return json;
  }
}

class DeviceTokenInput {
  const DeviceTokenInput({
    required this.token,
    required this.platform,
  });

  factory DeviceTokenInput.fromJson(Map<String, dynamic> json) => DeviceTokenInput(
        token: json["token"] as String,
        platform: DevicePlatform.fromWire(json["platform"] as String),
      );

  final String token;
  final DevicePlatform platform;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["token"] = token;
    json["platform"] = platform.wire;
    return json;
  }
}

class StartOtpRequest {
  const StartOtpRequest({
    required this.phone,
  });

  factory StartOtpRequest.fromJson(Map<String, dynamic> json) => StartOtpRequest(
        phone: json["phone"] as String,
      );

  /// E.164, Indian mobile. Redacted from every log line (rule 8).
  final String phone;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["phone"] = phone;
    return json;
  }
}

class StartOtpResponse {
  const StartOtpResponse({
    required this.remainingAttempts,
    required this.windowSeconds,
  });

  factory StartOtpResponse.fromJson(Map<String, dynamic> json) => StartOtpResponse(
        remainingAttempts: (json["remainingAttempts"] as num).toInt(),
        windowSeconds: (json["windowSeconds"] as num).toInt(),
      );

  /// Attempts left in the current window, after counting this one.
  final int remainingAttempts;
  /// How long the window lasts. The client shows this on a 429.
  final int windowSeconds;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["remainingAttempts"] = remainingAttempts;
    json["windowSeconds"] = windowSeconds;
    return json;
  }
}

/// Decides the object-key prefix and the MIME/size allowlist. The server picks
/// both — a client cannot widen either.
enum UploadPurpose {
  medicalReport("medical_report"),
  prescriptionScan("prescription_scan"),
  doctorPhoto("doctor_photo"),
  productImage("product_image"),
  doctorDocument("doctor_document"),
  bannerImage("banner_image"),
  landingMedia("landing_media"),
  doctorApplicationPhoto("doctor_application_photo"),
  doctorApplicationDocument("doctor_application_document");

  const UploadPurpose(this.wire);

  /// The value that travels on the wire. Never switch on `name`.
  final String wire;

  static UploadPurpose fromWire(String value) {
    for (final UploadPurpose member in values) {
      if (member.wire == value) return member;
    }
    throw ArgumentError.value(value, 'value', 'Unknown UploadPurpose');
  }
}

class SignUploadRequest {
  const SignUploadRequest({
    required this.purpose,
    required this.fileName,
    required this.contentType,
    required this.sizeBytes,
  });

  factory SignUploadRequest.fromJson(Map<String, dynamic> json) => SignUploadRequest(
        purpose: UploadPurpose.fromWire(json["purpose"] as String),
        fileName: json["fileName"] as String,
        contentType: json["contentType"] as String,
        sizeBytes: (json["sizeBytes"] as num).toInt(),
      );

  final UploadPurpose purpose;
  final String fileName;
  final String contentType;
  final int sizeBytes;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["purpose"] = purpose.wire;
    json["fileName"] = fileName;
    json["contentType"] = contentType;
    json["sizeBytes"] = sizeBytes;
    return json;
  }
}

/// Upload purposes allowed on the unauthenticated application form.
enum ApplicationUploadPurpose {
  doctorApplicationPhoto("doctor_application_photo"),
  doctorApplicationDocument("doctor_application_document");

  const ApplicationUploadPurpose(this.wire);

  /// The value that travels on the wire. Never switch on `name`.
  final String wire;

  static ApplicationUploadPurpose fromWire(String value) {
    for (final ApplicationUploadPurpose member in values) {
      if (member.wire == value) return member;
    }
    throw ArgumentError.value(value, 'value', 'Unknown ApplicationUploadPurpose');
  }
}

/// Unauthenticated upload for the practitioner application form. Only the two
/// `doctor_application_*` purposes are accepted.
class SignApplicationUploadRequest {
  const SignApplicationUploadRequest({
    required this.purpose,
    required this.fileName,
    required this.contentType,
    required this.sizeBytes,
  });

  factory SignApplicationUploadRequest.fromJson(Map<String, dynamic> json) => SignApplicationUploadRequest(
        purpose: ApplicationUploadPurpose.fromWire(json["purpose"] as String),
        fileName: json["fileName"] as String,
        contentType: json["contentType"] as String,
        sizeBytes: (json["sizeBytes"] as num).toInt(),
      );

  final ApplicationUploadPurpose purpose;
  final String fileName;
  final String contentType;
  final int sizeBytes;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["purpose"] = purpose.wire;
    json["fileName"] = fileName;
    json["contentType"] = contentType;
    json["sizeBytes"] = sizeBytes;
    return json;
  }
}

class SignedUpload {
  const SignedUpload({
    required this.uploadUrl,
    required this.objectKey,
    required this.expiresAt,
    required this.maxSizeBytes,
  });

  factory SignedUpload.fromJson(Map<String, dynamic> json) => SignedUpload(
        uploadUrl: json["uploadUrl"] as String,
        objectKey: json["objectKey"] as String,
        expiresAt: json["expiresAt"] as String,
        maxSizeBytes: (json["maxSizeBytes"] as num).toInt(),
      );

  /// PUT the bytes here with the same Content-Type. Single use.
  final String uploadUrl;
  /// Send this back on the record the file belongs to.
  final String objectKey;
  final String expiresAt;
  final int maxSizeBytes;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["uploadUrl"] = uploadUrl;
    json["objectKey"] = objectKey;
    json["expiresAt"] = expiresAt;
    json["maxSizeBytes"] = maxSizeBytes;
    return json;
  }
}

class DoctorList {
  const DoctorList({
    required this.data,
    required this.meta,
  });

  factory DoctorList.fromJson(Map<String, dynamic> json) => DoctorList(
        data: (json["data"] as List<dynamic>).map((dynamic e) => DoctorProfile.fromJson(e as Map<String, dynamic>)).toList(),
        meta: PaginationMeta.fromJson(json["meta"] as Map<String, dynamic>),
      );

  final List<DoctorProfile> data;
  final PaginationMeta meta;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["data"] = data.map((DoctorProfile e) => e.toJson()).toList();
    json["meta"] = meta.toJson();
    return json;
  }
}

class AvailabilitySlot {
  const AvailabilitySlot({
    required this.start,
    required this.end,
  });

  factory AvailabilitySlot.fromJson(Map<String, dynamic> json) => AvailabilitySlot(
        start: json["start"] as String,
        end: json["end"] as String,
      );

  final String start;
  final String end;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["start"] = start;
    json["end"] = end;
    return json;
  }
}

class WeeklyAvailability {
  const WeeklyAvailability({
    required this.dayOfWeek,
    required this.slots,
  });

  factory WeeklyAvailability.fromJson(Map<String, dynamic> json) => WeeklyAvailability(
        dayOfWeek: (json["dayOfWeek"] as num).toInt(),
        slots: (json["slots"] as List<dynamic>).map((dynamic e) => AvailabilitySlot.fromJson(e as Map<String, dynamic>)).toList(),
      );

  final int dayOfWeek;
  final List<AvailabilitySlot> slots;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["dayOfWeek"] = dayOfWeek;
    json["slots"] = slots.map((AvailabilitySlot e) => e.toJson()).toList();
    return json;
  }
}

class AvailabilityOverride {
  const AvailabilityOverride({
    required this.date,
    required this.isUnavailable,
    this.slots,
  });

  factory AvailabilityOverride.fromJson(Map<String, dynamic> json) => AvailabilityOverride(
        date: json["date"] as String,
        isUnavailable: json["isUnavailable"] as bool,
        slots: json["slots"] == null ? null : (json["slots"] as List<dynamic>).map((dynamic e) => AvailabilitySlot.fromJson(e as Map<String, dynamic>)).toList(),
      );

  final String date;
  final bool isUnavailable;
  final List<AvailabilitySlot>? slots;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["date"] = date;
    json["isUnavailable"] = isUnavailable;
    if (slots != null) json["slots"] = slots!.map((AvailabilitySlot e) => e.toJson()).toList();
    return json;
  }
}

class DoctorAvailability {
  const DoctorAvailability({
    required this.doctorId,
    required this.timezone,
    required this.weekly,
    required this.overrides,
  });

  factory DoctorAvailability.fromJson(Map<String, dynamic> json) => DoctorAvailability(
        doctorId: json["doctorId"] as String,
        timezone: json["timezone"] as String,
        weekly: (json["weekly"] as List<dynamic>).map((dynamic e) => WeeklyAvailability.fromJson(e as Map<String, dynamic>)).toList(),
        overrides: (json["overrides"] as List<dynamic>).map((dynamic e) => AvailabilityOverride.fromJson(e as Map<String, dynamic>)).toList(),
      );

  final ObjectId doctorId;
  final String timezone;
  final List<WeeklyAvailability> weekly;
  final List<AvailabilityOverride> overrides;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["doctorId"] = doctorId;
    json["timezone"] = timezone;
    json["weekly"] = weekly.map((WeeklyAvailability e) => e.toJson()).toList();
    json["overrides"] = overrides.map((AvailabilityOverride e) => e.toJson()).toList();
    return json;
  }
}

class DoctorAvailabilityInput {
  const DoctorAvailabilityInput({
    this.timezone,
    required this.weekly,
    this.overrides,
  });

  factory DoctorAvailabilityInput.fromJson(Map<String, dynamic> json) => DoctorAvailabilityInput(
        timezone: json["timezone"] == null ? null : json["timezone"] as String,
        weekly: (json["weekly"] as List<dynamic>).map((dynamic e) => WeeklyAvailability.fromJson(e as Map<String, dynamic>)).toList(),
        overrides: json["overrides"] == null ? null : (json["overrides"] as List<dynamic>).map((dynamic e) => AvailabilityOverride.fromJson(e as Map<String, dynamic>)).toList(),
      );

  final String? timezone;
  final List<WeeklyAvailability> weekly;
  final List<AvailabilityOverride>? overrides;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    if (timezone != null) json["timezone"] = timezone!;
    json["weekly"] = weekly.map((WeeklyAvailability e) => e.toJson()).toList();
    if (overrides != null) json["overrides"] = overrides!.map((AvailabilityOverride e) => e.toJson()).toList();
    return json;
  }
}

class DoctorPresence {
  const DoctorPresence({
    required this.doctorId,
    required this.status,
    this.manualOverride,
    this.lastHeartbeatAt,
  });

  factory DoctorPresence.fromJson(Map<String, dynamic> json) => DoctorPresence(
        doctorId: json["doctorId"] as String,
        status: PresenceStatus.fromWire(json["status"] as String),
        manualOverride: json["manualOverride"] == null ? null : PresenceStatus.fromWire(json["manualOverride"] as String),
        lastHeartbeatAt: json["lastHeartbeatAt"] == null ? null : json["lastHeartbeatAt"] as String,
      );

  final ObjectId doctorId;
  final PresenceStatus status;
  final PresenceStatus? manualOverride;
  final String? lastHeartbeatAt;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["doctorId"] = doctorId;
    json["status"] = status.wire;
    if (manualOverride != null) json["manualOverride"] = manualOverride!.wire;
    if (lastHeartbeatAt != null) json["lastHeartbeatAt"] = lastHeartbeatAt!;
    return json;
  }
}

/// Sets the doctor's manual override. **Omit `manualOverride` to clear it** and
/// hand the decision back to the published schedule and the heartbeat.
///
/// Optional rather than required on purpose: without a way to clear it, the
/// toggle is a one-way door. A doctor who marks themselves Busy for an hour has
/// no route back to "follow my hours", and `manualOverride: 'available'` is not
/// the same thing — it means "always available", including at 3am.
class PresenceUpdateRequest {
  const PresenceUpdateRequest({
    this.manualOverride,
  });

  factory PresenceUpdateRequest.fromJson(Map<String, dynamic> json) => PresenceUpdateRequest(
        manualOverride: json["manualOverride"] == null ? null : PresenceStatus.fromWire(json["manualOverride"] as String),
      );

  final PresenceStatus? manualOverride;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    if (manualOverride != null) json["manualOverride"] = manualOverride!.wire;
    return json;
  }
}

/// The edits a practitioner may make that take effect **immediately**.
///
/// Deliberately narrow. Anything a patient uses to choose a Vaidya — name,
/// specialisations, qualifications, registration number, photo, fee, location — is
/// not here; it goes through `POST /doctors/me/profile-changes` and waits for an
/// admin. What remains is operational: how they describe themselves in prose, which
/// languages they speak, and whether they are taking new patients.
///
/// `bio` and `languages` are reviewable-adjacent but not gated, and that is a
/// judgement rather than an oversight: neither is a verifiable claim about
/// credentials, and putting a queue in front of "I am on holiday next week" turns
/// the workflow into something practitioners route around.
class UpdateDoctorProfileRequest {
  const UpdateDoctorProfileRequest({
    this.bio,
    this.languages,
    this.isAcceptingPatients,
  });

  factory UpdateDoctorProfileRequest.fromJson(Map<String, dynamic> json) => UpdateDoctorProfileRequest(
        bio: json["bio"] == null ? null : json["bio"] as String,
        languages: json["languages"] == null ? null : (json["languages"] as List<dynamic>).map((dynamic e) => e as String).toList(),
        isAcceptingPatients: json["isAcceptingPatients"] == null ? null : json["isAcceptingPatients"] as bool,
      );

  final String? bio;
  final List<String>? languages;
  final bool? isAcceptingPatients;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    if (bio != null) json["bio"] = bio!;
    if (languages != null) json["languages"] = languages!.map((String e) => e).toList();
    if (isAcceptingPatients != null) json["isAcceptingPatients"] = isAcceptingPatients!;
    return json;
  }
}

class AvailableSlot {
  const AvailableSlot({
    required this.startsAt,
    required this.endsAt,
  });

  factory AvailableSlot.fromJson(Map<String, dynamic> json) => AvailableSlot(
        startsAt: json["startsAt"] as String,
        endsAt: json["endsAt"] as String,
      );

  final String startsAt;
  final String endsAt;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["startsAt"] = startsAt;
    json["endsAt"] = endsAt;
    return json;
  }
}

/// A verification document — a degree certificate, a council registration, an
/// identity paper. **Never returned on a public or practitioner-facing payload.**
/// Only `GET /admin/doctors/{doctorId}` carries these, and only as short-TTL signed
/// URLs minted after the caller has been checked.
class DoctorDocument {
  const DoctorDocument({
    this.objectKey,
    this.url,
    required this.fileName,
    required this.mimeType,
    required this.sizeBytes,
    this.label,
    required this.uploadedAt,
  });

  factory DoctorDocument.fromJson(Map<String, dynamic> json) => DoctorDocument(
        objectKey: json["objectKey"] == null ? null : json["objectKey"] as String,
        url: json["url"] == null ? null : json["url"] as String,
        fileName: json["fileName"] as String,
        mimeType: json["mimeType"] as String,
        sizeBytes: (json["sizeBytes"] as num).toInt(),
        label: json["label"] == null ? null : json["label"] as String,
        uploadedAt: json["uploadedAt"] as String,
      );

  /// Storage key. Present on admin reads only; never public.
  final String? objectKey;
  /// Short-TTL signed URL. Minted per request, never stored.
  final String? url;
  final String fileName;
  final String mimeType;
  final int sizeBytes;
  final String? label;
  final String uploadedAt;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    if (objectKey != null) json["objectKey"] = objectKey!;
    if (url != null) json["url"] = url!;
    json["fileName"] = fileName;
    json["mimeType"] = mimeType;
    json["sizeBytes"] = sizeBytes;
    if (label != null) json["label"] = label!;
    json["uploadedAt"] = uploadedAt;
    return json;
  }
}

enum DoctorProfileChangeStatus {
  pending("pending"),
  approved("approved"),
  rejected("rejected");

  const DoctorProfileChangeStatus(this.wire);

  /// The value that travels on the wire. Never switch on `name`.
  final String wire;

  static DoctorProfileChangeStatus fromWire(String value) {
    for (final DoctorProfileChangeStatus member in values) {
      if (member.wire == value) return member;
    }
    throw ArgumentError.value(value, 'value', 'Unknown DoctorProfileChangeStatus');
  }
}

/// The reviewable half of a practitioner's profile. Every field is optional: a
/// change request carries only what is being changed, and the same shape is used
/// for the approved values it is being compared against, so an admin sees a true
/// field-by-field diff rather than two whole profiles.
class DoctorProfileChangeFields {
  const DoctorProfileChangeFields({
    this.name,
    this.specialisations,
    this.qualifications,
    this.registrationNumber,
    this.registrationCouncil,
    this.city,
    this.state,
    this.experienceYears,
    this.consultationFee,
    this.photoObjectKey,
    this.documents,
  });

  factory DoctorProfileChangeFields.fromJson(Map<String, dynamic> json) => DoctorProfileChangeFields(
        name: json["name"] == null ? null : json["name"] as String,
        specialisations: json["specialisations"] == null ? null : (json["specialisations"] as List<dynamic>).map((dynamic e) => e as String).toList(),
        qualifications: json["qualifications"] == null ? null : (json["qualifications"] as List<dynamic>).map((dynamic e) => e as String).toList(),
        registrationNumber: json["registrationNumber"] == null ? null : json["registrationNumber"] as String,
        registrationCouncil: json["registrationCouncil"] == null ? null : json["registrationCouncil"] as String,
        city: json["city"] == null ? null : json["city"] as String,
        state: json["state"] == null ? null : json["state"] as String,
        experienceYears: json["experienceYears"] == null ? null : (json["experienceYears"] as num).toInt(),
        consultationFee: json["consultationFee"] == null ? null : (json["consultationFee"] as num).toInt(),
        photoObjectKey: json["photoObjectKey"] == null ? null : json["photoObjectKey"] as String,
        documents: json["documents"] == null ? null : (json["documents"] as List<dynamic>).map((dynamic e) => DoctorDocumentInput.fromJson(e as Map<String, dynamic>)).toList(),
      );

  final String? name;
  final List<String>? specialisations;
  final List<String>? qualifications;
  final String? registrationNumber;
  final String? registrationCouncil;
  final String? city;
  final String? state;
  final int? experienceYears;
  final Paise? consultationFee;
  final String? photoObjectKey;
  final List<DoctorDocumentInput>? documents;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    if (name != null) json["name"] = name!;
    if (specialisations != null) json["specialisations"] = specialisations!.map((String e) => e).toList();
    if (qualifications != null) json["qualifications"] = qualifications!.map((String e) => e).toList();
    if (registrationNumber != null) json["registrationNumber"] = registrationNumber!;
    if (registrationCouncil != null) json["registrationCouncil"] = registrationCouncil!;
    if (city != null) json["city"] = city!;
    if (state != null) json["state"] = state!;
    if (experienceYears != null) json["experienceYears"] = experienceYears!;
    if (consultationFee != null) json["consultationFee"] = consultationFee!;
    if (photoObjectKey != null) json["photoObjectKey"] = photoObjectKey!;
    if (documents != null) json["documents"] = documents!.map((DoctorDocumentInput e) => e.toJson()).toList();
    return json;
  }
}

class DoctorProfileChange {
  const DoctorProfileChange({
    required this.id,
    required this.doctorId,
    required this.doctorName,
    required this.status,
    required this.requested,
    required this.current,
    this.reviewerNote,
    this.reviewedAt,
    required this.createdAt,
  });

  factory DoctorProfileChange.fromJson(Map<String, dynamic> json) => DoctorProfileChange(
        id: json["id"] as String,
        doctorId: json["doctorId"] as String,
        doctorName: json["doctorName"] as String,
        status: DoctorProfileChangeStatus.fromWire(json["status"] as String),
        requested: DoctorProfileChangeFields.fromJson(json["requested"] as Map<String, dynamic>),
        current: DoctorProfileChangeFields.fromJson(json["current"] as Map<String, dynamic>),
        reviewerNote: json["reviewerNote"] == null ? null : json["reviewerNote"] as String,
        reviewedAt: json["reviewedAt"] == null ? null : json["reviewedAt"] as String,
        createdAt: json["createdAt"] as String,
      );

  final ObjectId id;
  final ObjectId doctorId;
  final String doctorName;
  final DoctorProfileChangeStatus status;
  final DoctorProfileChangeFields requested;
  /// The approved values **as they were when the change was submitted**. Frozen
  /// rather than read live, so the diff an admin approves is the diff the
  /// practitioner saw.
  final DoctorProfileChangeFields current;
  final String? reviewerNote;
  final String? reviewedAt;
  final String createdAt;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["id"] = id;
    json["doctorId"] = doctorId;
    json["doctorName"] = doctorName;
    json["status"] = status.wire;
    json["requested"] = requested.toJson();
    json["current"] = current.toJson();
    if (reviewerNote != null) json["reviewerNote"] = reviewerNote!;
    if (reviewedAt != null) json["reviewedAt"] = reviewedAt!;
    json["createdAt"] = createdAt;
    return json;
  }
}

class DoctorProfileChangeList {
  const DoctorProfileChangeList({
    required this.data,
    required this.meta,
  });

  factory DoctorProfileChangeList.fromJson(Map<String, dynamic> json) => DoctorProfileChangeList(
        data: (json["data"] as List<dynamic>).map((dynamic e) => DoctorProfileChange.fromJson(e as Map<String, dynamic>)).toList(),
        meta: PaginationMeta.fromJson(json["meta"] as Map<String, dynamic>),
      );

  final List<DoctorProfileChange> data;
  final PaginationMeta meta;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["data"] = data.map((DoctorProfileChange e) => e.toJson()).toList();
    json["meta"] = meta.toJson();
    return json;
  }
}

/// A rejection note is strongly advised and not enforced — a practitioner told
/// only "rejected" has nothing to correct, but an admin blocked by a required field
/// writes "no" and moves on, which is worse.
class ReviewProfileChangeRequest {
  const ReviewProfileChangeRequest({
    this.note,
  });

  factory ReviewProfileChangeRequest.fromJson(Map<String, dynamic> json) => ReviewProfileChangeRequest(
        note: json["note"] == null ? null : json["note"] as String,
      );

  final String? note;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    if (note != null) json["note"] = note!;
    return json;
  }
}

/// The masked form, and the **only** shape a practitioner or a listing ever sees.
/// `last4` is stored in plaintext beside the sealed fields precisely so a screen can
/// say "•••• 4471" without decrypting anything — which keeps the audited reveal a
/// deliberate act rather than something every page does by accident.
class PayoutDetailsSummary {
  const PayoutDetailsSummary({
    required this.configured,
    this.method,
    this.last4,
    this.bankName,
    this.updatedAt,
  });

  factory PayoutDetailsSummary.fromJson(Map<String, dynamic> json) => PayoutDetailsSummary(
        configured: json["configured"] as bool,
        method: json["method"] == null ? null : PayoutDetailsMethod.fromWire(json["method"] as String),
        last4: json["last4"] == null ? null : json["last4"] as String,
        bankName: json["bankName"] == null ? null : json["bankName"] as String,
        updatedAt: json["updatedAt"] == null ? null : json["updatedAt"] as String,
      );

  final bool configured;
  final PayoutDetailsMethod? method;
  final String? last4;
  final String? bankName;
  final String? updatedAt;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["configured"] = configured;
    if (method != null) json["method"] = method!.wire;
    if (last4 != null) json["last4"] = last4!;
    if (bankName != null) json["bankName"] = bankName!;
    if (updatedAt != null) json["updatedAt"] = updatedAt!;
    return json;
  }
}

/// Decrypted. Returned by exactly one endpoint —
/// `GET /admin/doctors/{doctorId}/payout-details` — which writes an audit row
/// before it answers. Reading somebody's bank account leaves a trace.
class PayoutDetailsFull {
  const PayoutDetailsFull({
    required this.method,
    this.upiId,
    this.accountHolderName,
    this.accountNumber,
    this.ifsc,
    this.bankName,
    required this.updatedAt,
  });

  factory PayoutDetailsFull.fromJson(Map<String, dynamic> json) => PayoutDetailsFull(
        method: PayoutDetailsMethod.fromWire(json["method"] as String),
        upiId: json["upiId"] == null ? null : json["upiId"] as String,
        accountHolderName: json["accountHolderName"] == null ? null : json["accountHolderName"] as String,
        accountNumber: json["accountNumber"] == null ? null : json["accountNumber"] as String,
        ifsc: json["ifsc"] == null ? null : json["ifsc"] as String,
        bankName: json["bankName"] == null ? null : json["bankName"] as String,
        updatedAt: json["updatedAt"] as String,
      );

  final PayoutDetailsMethod method;
  final String? upiId;
  final String? accountHolderName;
  final String? accountNumber;
  final String? ifsc;
  final String? bankName;
  final String updatedAt;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["method"] = method.wire;
    if (upiId != null) json["upiId"] = upiId!;
    if (accountHolderName != null) json["accountHolderName"] = accountHolderName!;
    if (accountNumber != null) json["accountNumber"] = accountNumber!;
    if (ifsc != null) json["ifsc"] = ifsc!;
    if (bankName != null) json["bankName"] = bankName!;
    json["updatedAt"] = updatedAt;
    return json;
  }
}

/// Both consents a practitioner gives, each with its version.
///
/// Distinct from `ConsentRecord`, which records the single DPDP privacy consent
/// every user gives and is already carried on the data export. A practitioner
/// agrees to two separate things — the privacy notice and the terms of engagement —
/// and DPDP wants consent demonstrable, which means knowing *to what*, not just
/// that a box was ticked.
class DoctorConsentRecord {
  const DoctorConsentRecord({
    this.privacyAcceptedAt,
    this.privacyVersion,
    this.termsAcceptedAt,
    this.termsVersion,
  });

  factory DoctorConsentRecord.fromJson(Map<String, dynamic> json) => DoctorConsentRecord(
        privacyAcceptedAt: json["privacyAcceptedAt"] == null ? null : json["privacyAcceptedAt"] as String,
        privacyVersion: json["privacyVersion"] == null ? null : json["privacyVersion"] as String,
        termsAcceptedAt: json["termsAcceptedAt"] == null ? null : json["termsAcceptedAt"] as String,
        termsVersion: json["termsVersion"] == null ? null : json["termsVersion"] as String,
      );

  final String? privacyAcceptedAt;
  final String? privacyVersion;
  final String? termsAcceptedAt;
  final String? termsVersion;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    if (privacyAcceptedAt != null) json["privacyAcceptedAt"] = privacyAcceptedAt!;
    if (privacyVersion != null) json["privacyVersion"] = privacyVersion!;
    if (termsAcceptedAt != null) json["termsAcceptedAt"] = termsAcceptedAt!;
    if (termsVersion != null) json["termsVersion"] = termsVersion!;
    return json;
  }
}

/// Everything an admin needs to verify a registration, in one payload.
class AdminDoctorDetail {
  const AdminDoctorDetail({
    required this.doctor,
    this.email,
    this.phone,
    required this.documents,
    required this.payoutDetails,
    required this.consents,
    this.availability,
    this.verificationNote,
    this.pendingChange,
  });

  factory AdminDoctorDetail.fromJson(Map<String, dynamic> json) => AdminDoctorDetail(
        doctor: DoctorProfile.fromJson(json["doctor"] as Map<String, dynamic>),
        email: json["email"] == null ? null : json["email"] as String,
        phone: json["phone"] == null ? null : json["phone"] as String,
        documents: (json["documents"] as List<dynamic>).map((dynamic e) => DoctorDocument.fromJson(e as Map<String, dynamic>)).toList(),
        payoutDetails: PayoutDetailsSummary.fromJson(json["payoutDetails"] as Map<String, dynamic>),
        consents: DoctorConsentRecord.fromJson(json["consents"] as Map<String, dynamic>),
        availability: json["availability"] == null ? null : DoctorAvailability.fromJson(json["availability"] as Map<String, dynamic>),
        verificationNote: json["verificationNote"] == null ? null : json["verificationNote"] as String,
        pendingChange: json["pendingChange"] == null ? null : DoctorProfileChange.fromJson(json["pendingChange"] as Map<String, dynamic>),
      );

  final DoctorProfile doctor;
  final String? email;
  final String? phone;
  final List<DoctorDocument> documents;
  final PayoutDetailsSummary payoutDetails;
  final DoctorConsentRecord consents;
  final DoctorAvailability? availability;
  final String? verificationNote;
  final DoctorProfileChange? pendingChange;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["doctor"] = doctor.toJson();
    if (email != null) json["email"] = email!;
    if (phone != null) json["phone"] = phone!;
    json["documents"] = documents.map((DoctorDocument e) => e.toJson()).toList();
    json["payoutDetails"] = payoutDetails.toJson();
    json["consents"] = consents.toJson();
    if (availability != null) json["availability"] = availability!.toJson();
    if (verificationNote != null) json["verificationNote"] = verificationNote!;
    if (pendingChange != null) json["pendingChange"] = pendingChange!.toJson();
    return json;
  }
}

/// The profile and the next available slots. **Reviews are not here** — they are
/// paginated at `GET /doctors/{doctorId}/reviews`, and embedding them created a
/// module cycle on the server. The profile page fetches both in parallel.
class PublicDoctorDetail {
  const PublicDoctorDetail({
    required this.doctor,
    required this.nextSlots,
  });

  factory PublicDoctorDetail.fromJson(Map<String, dynamic> json) => PublicDoctorDetail(
        doctor: DoctorProfile.fromJson(json["doctor"] as Map<String, dynamic>),
        nextSlots: (json["nextSlots"] as List<dynamic>).map((dynamic e) => AvailableSlot.fromJson(e as Map<String, dynamic>)).toList(),
      );

  final DoctorProfile doctor;
  final List<AvailableSlot> nextSlots;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["doctor"] = doctor.toJson();
    json["nextSlots"] = nextSlots.map((AvailableSlot e) => e.toJson()).toList();
    return json;
  }
}

/// The practitioner's landing figures. Every money field is **net of the platform
/// commission except the two named `gross`**, because "what did I earn today" and
/// "what did the patient pay" are different questions and a screen that answers one
/// while looking like the other is how a payout dispute starts.
///
/// "Today" and "this month" are Indian calendar periods, not rolling windows —
/// everyone reading this screen is in one timezone and a figure that resets at
/// 05:30 is a figure nobody trusts.
class DoctorDashboard {
  const DoctorDashboard({
    required this.todayConsultations,
    required this.completedToday,
    required this.grossToday,
    required this.earningsToday,
    required this.monthGross,
    required this.monthEarnings,
    required this.pendingPayout,
    required this.paidToDate,
    required this.ringing,
  });

  factory DoctorDashboard.fromJson(Map<String, dynamic> json) => DoctorDashboard(
        todayConsultations: (json["todayConsultations"] as num).toInt(),
        completedToday: (json["completedToday"] as num).toInt(),
        grossToday: (json["grossToday"] as num).toInt(),
        earningsToday: (json["earningsToday"] as num).toInt(),
        monthGross: (json["monthGross"] as num).toInt(),
        monthEarnings: (json["monthEarnings"] as num).toInt(),
        pendingPayout: (json["pendingPayout"] as num).toInt(),
        paidToDate: (json["paidToDate"] as num).toInt(),
        ringing: (json["ringing"] as List<dynamic>).map((dynamic e) => Consultation.fromJson(e as Map<String, dynamic>)).toList(),
      );

  final int todayConsultations;
  final int completedToday;
  final Paise grossToday;
  final Paise earningsToday;
  final Paise monthGross;
  final Paise monthEarnings;
  final Paise pendingPayout;
  final Paise paidToDate;
  final List<Consultation> ringing;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["todayConsultations"] = todayConsultations;
    json["completedToday"] = completedToday;
    json["grossToday"] = grossToday;
    json["earningsToday"] = earningsToday;
    json["monthGross"] = monthGross;
    json["monthEarnings"] = monthEarnings;
    json["pendingPayout"] = pendingPayout;
    json["paidToDate"] = paidToDate;
    json["ringing"] = ringing.map((Consultation e) => e.toJson()).toList();
    return json;
  }
}

/// Where a single consultation's earnings have got to. `unpaid` means it has not
/// been included in any payout batch yet — it is the practitioner's pending
/// balance, not a problem.
enum EarningsPayoutStatus {
  unpaid("unpaid"),
  pending("pending"),
  processing("processing"),
  paid("paid"),
  cancelled("cancelled");

  const EarningsPayoutStatus(this.wire);

  /// The value that travels on the wire. Never switch on `name`.
  final String wire;

  static EarningsPayoutStatus fromWire(String value) {
    for (final EarningsPayoutStatus member in values) {
      if (member.wire == value) return member;
    }
    throw ArgumentError.value(value, 'value', 'Unknown EarningsPayoutStatus');
  }
}

/// One completed, paid, unrefunded consultation and what it earned.
///
/// `commissionBps` is the rate that consultation was **settled at**, not the rate
/// in force today. A platform that changed its cut last week must not restate what
/// a practitioner earned last month, which is why the rate is stamped onto the
/// consultation at completion rather than read live.
class EarningsLine {
  const EarningsLine({
    required this.consultationId,
    required this.at,
    this.patientName,
    required this.gross,
    required this.commission,
    required this.net,
    required this.commissionBps,
    required this.payoutStatus,
    this.payoutId,
  });

  factory EarningsLine.fromJson(Map<String, dynamic> json) => EarningsLine(
        consultationId: json["consultationId"] as String,
        at: json["at"] as String,
        patientName: json["patientName"] == null ? null : json["patientName"] as String,
        gross: (json["gross"] as num).toInt(),
        commission: (json["commission"] as num).toInt(),
        net: (json["net"] as num).toInt(),
        commissionBps: (json["commissionBps"] as num).toInt(),
        payoutStatus: EarningsPayoutStatus.fromWire(json["payoutStatus"] as String),
        payoutId: json["payoutId"] == null ? null : json["payoutId"] as String,
      );

  final ObjectId consultationId;
  final String at;
  final String? patientName;
  final Paise gross;
  final Paise commission;
  final Paise net;
  final Bps commissionBps;
  final EarningsPayoutStatus payoutStatus;
  final ObjectId? payoutId;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["consultationId"] = consultationId;
    json["at"] = at;
    if (patientName != null) json["patientName"] = patientName!;
    json["gross"] = gross;
    json["commission"] = commission;
    json["net"] = net;
    json["commissionBps"] = commissionBps;
    json["payoutStatus"] = payoutStatus.wire;
    if (payoutId != null) json["payoutId"] = payoutId!;
    return json;
  }
}

/// Free follow-ups are counted and never valued. They earn nothing by design, and
/// folding them into the consultation count without saying so would make a
/// practitioner's average-per-consultation look like a pay cut.
class EarningsSummary {
  const EarningsSummary({
    required this.consultations,
    required this.freeFollowUps,
    required this.gross,
    required this.commission,
    required this.net,
    required this.pendingPayout,
    required this.paidOut,
  });

  factory EarningsSummary.fromJson(Map<String, dynamic> json) => EarningsSummary(
        consultations: (json["consultations"] as num).toInt(),
        freeFollowUps: (json["freeFollowUps"] as num).toInt(),
        gross: (json["gross"] as num).toInt(),
        commission: (json["commission"] as num).toInt(),
        net: (json["net"] as num).toInt(),
        pendingPayout: (json["pendingPayout"] as num).toInt(),
        paidOut: (json["paidOut"] as num).toInt(),
      );

  final int consultations;
  final int freeFollowUps;
  final Paise gross;
  final Paise commission;
  final Paise net;
  final Paise pendingPayout;
  final Paise paidOut;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["consultations"] = consultations;
    json["freeFollowUps"] = freeFollowUps;
    json["gross"] = gross;
    json["commission"] = commission;
    json["net"] = net;
    json["pendingPayout"] = pendingPayout;
    json["paidOut"] = paidOut;
    return json;
  }
}

/// One day or one month of the range, for the chart.
class EarningsBucket {
  const EarningsBucket({
    required this.label,
    required this.gross,
    required this.commission,
    required this.net,
    required this.consultations,
  });

  factory EarningsBucket.fromJson(Map<String, dynamic> json) => EarningsBucket(
        label: json["label"] as String,
        gross: (json["gross"] as num).toInt(),
        commission: (json["commission"] as num).toInt(),
        net: (json["net"] as num).toInt(),
        consultations: (json["consultations"] as num).toInt(),
      );

  final String label;
  final Paise gross;
  final Paise commission;
  final Paise net;
  final int consultations;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["label"] = label;
    json["gross"] = gross;
    json["commission"] = commission;
    json["net"] = net;
    json["consultations"] = consultations;
    return json;
  }
}

class EarningsReport {
  const EarningsReport({
    required this.from,
    required this.to,
    required this.summary,
    required this.buckets,
    required this.lines,
  });

  factory EarningsReport.fromJson(Map<String, dynamic> json) => EarningsReport(
        from: json["from"] as String,
        to: json["to"] as String,
        summary: EarningsSummary.fromJson(json["summary"] as Map<String, dynamic>),
        buckets: (json["buckets"] as List<dynamic>).map((dynamic e) => EarningsBucket.fromJson(e as Map<String, dynamic>)).toList(),
        lines: (json["lines"] as List<dynamic>).map((dynamic e) => EarningsLine.fromJson(e as Map<String, dynamic>)).toList(),
      );

  final String from;
  final String to;
  final EarningsSummary summary;
  final List<EarningsBucket> buckets;
  final List<EarningsLine> lines;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["from"] = from;
    json["to"] = to;
    json["summary"] = summary.toJson();
    json["buckets"] = buckets.map((EarningsBucket e) => e.toJson()).toList();
    json["lines"] = lines.map((EarningsLine e) => e.toJson()).toList();
    return json;
  }
}

/// `paid` records that the company transferred the money by whatever means it
/// actually uses. **Nothing in this platform moves money to a practitioner** — a
/// payout row is a record of an external transfer, not an instruction to make one.
enum PayoutStatus {
  pending("pending"),
  processing("processing"),
  paid("paid"),
  cancelled("cancelled");

  const PayoutStatus(this.wire);

  /// The value that travels on the wire. Never switch on `name`.
  final String wire;

  static PayoutStatus fromWire(String value) {
    for (final PayoutStatus member in values) {
      if (member.wire == value) return member;
    }
    throw ArgumentError.value(value, 'value', 'Unknown PayoutStatus');
  }
}

enum PayoutMethod {
  bankTransfer("bank_transfer"),
  upi("upi"),
  cheque("cheque"),
  cash("cash"),
  other("other");

  const PayoutMethod(this.wire);

  /// The value that travels on the wire. Never switch on `name`.
  final String wire;

  static PayoutMethod fromWire(String value) {
    for (final PayoutMethod member in values) {
      if (member.wire == value) return member;
    }
    throw ArgumentError.value(value, 'value', 'Unknown PayoutMethod');
  }
}

class DoctorPayout {
  const DoctorPayout({
    required this.id,
    required this.doctorId,
    required this.doctorName,
    required this.periodFrom,
    required this.periodTo,
    required this.consultationCount,
    required this.gross,
    required this.commission,
    required this.net,
    required this.status,
    this.method,
    this.reference,
    this.notes,
    this.paidAt,
    required this.createdAt,
  });

  factory DoctorPayout.fromJson(Map<String, dynamic> json) => DoctorPayout(
        id: json["id"] as String,
        doctorId: json["doctorId"] as String,
        doctorName: json["doctorName"] as String,
        periodFrom: json["periodFrom"] as String,
        periodTo: json["periodTo"] as String,
        consultationCount: (json["consultationCount"] as num).toInt(),
        gross: (json["gross"] as num).toInt(),
        commission: (json["commission"] as num).toInt(),
        net: (json["net"] as num).toInt(),
        status: PayoutStatus.fromWire(json["status"] as String),
        method: json["method"] == null ? null : PayoutMethod.fromWire(json["method"] as String),
        reference: json["reference"] == null ? null : json["reference"] as String,
        notes: json["notes"] == null ? null : json["notes"] as String,
        paidAt: json["paidAt"] == null ? null : json["paidAt"] as String,
        createdAt: json["createdAt"] as String,
      );

  final ObjectId id;
  final ObjectId doctorId;
  final String doctorName;
  final String periodFrom;
  final String periodTo;
  final int consultationCount;
  final Paise gross;
  final Paise commission;
  final Paise net;
  final PayoutStatus status;
  final PayoutMethod? method;
  final String? reference;
  final String? notes;
  final String? paidAt;
  final String createdAt;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["id"] = id;
    json["doctorId"] = doctorId;
    json["doctorName"] = doctorName;
    json["periodFrom"] = periodFrom;
    json["periodTo"] = periodTo;
    json["consultationCount"] = consultationCount;
    json["gross"] = gross;
    json["commission"] = commission;
    json["net"] = net;
    json["status"] = status.wire;
    if (method != null) json["method"] = method!.wire;
    if (reference != null) json["reference"] = reference!;
    if (notes != null) json["notes"] = notes!;
    if (paidAt != null) json["paidAt"] = paidAt!;
    json["createdAt"] = createdAt;
    return json;
  }
}

class DoctorPayoutList {
  const DoctorPayoutList({
    required this.data,
    required this.meta,
  });

  factory DoctorPayoutList.fromJson(Map<String, dynamic> json) => DoctorPayoutList(
        data: (json["data"] as List<dynamic>).map((dynamic e) => DoctorPayout.fromJson(e as Map<String, dynamic>)).toList(),
        meta: PaginationMeta.fromJson(json["meta"] as Map<String, dynamic>),
      );

  final List<DoctorPayout> data;
  final PaginationMeta meta;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["data"] = data.map((DoctorPayout e) => e.toJson()).toList();
    json["meta"] = meta.toJson();
    return json;
  }
}

/// Gathers every completed, paid, unrefunded consultation in the window that is
/// not already in a payout, and records the batch. An empty window is refused
/// rather than creating a zero payout, which would be a row nobody can explain.
class CreatePayoutRequest {
  const CreatePayoutRequest({
    required this.doctorId,
    required this.from,
    required this.to,
    this.notes,
  });

  factory CreatePayoutRequest.fromJson(Map<String, dynamic> json) => CreatePayoutRequest(
        doctorId: json["doctorId"] as String,
        from: json["from"] as String,
        to: json["to"] as String,
        notes: json["notes"] == null ? null : json["notes"] as String,
      );

  final ObjectId doctorId;
  final String from;
  final String to;
  final String? notes;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["doctorId"] = doctorId;
    json["from"] = from;
    json["to"] = to;
    if (notes != null) json["notes"] = notes!;
    return json;
  }
}

/// `status` moves the batch along. `paidAt` is set by the server when the status
/// becomes `paid` and is not accepted here — a payout date typed by hand drifts
/// from the transfer it records.
class UpdatePayoutRequest {
  const UpdatePayoutRequest({
    this.status,
    this.method,
    this.reference,
    this.notes,
  });

  factory UpdatePayoutRequest.fromJson(Map<String, dynamic> json) => UpdatePayoutRequest(
        status: json["status"] == null ? null : PayoutStatus.fromWire(json["status"] as String),
        method: json["method"] == null ? null : PayoutMethod.fromWire(json["method"] as String),
        reference: json["reference"] == null ? null : json["reference"] as String,
        notes: json["notes"] == null ? null : json["notes"] as String,
      );

  final PayoutStatus? status;
  final PayoutMethod? method;
  final String? reference;
  final String? notes;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    if (status != null) json["status"] = status!.wire;
    if (method != null) json["method"] = method!.wire;
    if (reference != null) json["reference"] = reference!;
    if (notes != null) json["notes"] = notes!;
    return json;
  }
}

class PayoutSummaryRow {
  const PayoutSummaryRow({
    required this.doctorId,
    required this.doctorName,
    required this.consultations,
    required this.gross,
    required this.commission,
    required this.net,
    required this.pendingPayout,
    required this.paidOut,
  });

  factory PayoutSummaryRow.fromJson(Map<String, dynamic> json) => PayoutSummaryRow(
        doctorId: json["doctorId"] as String,
        doctorName: json["doctorName"] as String,
        consultations: (json["consultations"] as num).toInt(),
        gross: (json["gross"] as num).toInt(),
        commission: (json["commission"] as num).toInt(),
        net: (json["net"] as num).toInt(),
        pendingPayout: (json["pendingPayout"] as num).toInt(),
        paidOut: (json["paidOut"] as num).toInt(),
      );

  final ObjectId doctorId;
  final String doctorName;
  final int consultations;
  final Paise gross;
  final Paise commission;
  final Paise net;
  final Paise pendingPayout;
  final Paise paidOut;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["doctorId"] = doctorId;
    json["doctorName"] = doctorName;
    json["consultations"] = consultations;
    json["gross"] = gross;
    json["commission"] = commission;
    json["net"] = net;
    json["pendingPayout"] = pendingPayout;
    json["paidOut"] = paidOut;
    return json;
  }
}

class PayoutSummary {
  const PayoutSummary({
    required this.data,
  });

  factory PayoutSummary.fromJson(Map<String, dynamic> json) => PayoutSummary(
        data: (json["data"] as List<dynamic>).map((dynamic e) => PayoutSummaryRow.fromJson(e as Map<String, dynamic>)).toList(),
      );

  final List<PayoutSummaryRow> data;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["data"] = data.map((PayoutSummaryRow e) => e.toJson()).toList();
    return json;
  }
}

class ConsultationList {
  const ConsultationList({
    required this.data,
    required this.meta,
  });

  factory ConsultationList.fromJson(Map<String, dynamic> json) => ConsultationList(
        data: (json["data"] as List<dynamic>).map((dynamic e) => Consultation.fromJson(e as Map<String, dynamic>)).toList(),
        meta: PaginationMeta.fromJson(json["meta"] as Map<String, dynamic>),
      );

  final List<Consultation> data;
  final PaginationMeta meta;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["data"] = data.map((Consultation e) => e.toJson()).toList();
    json["meta"] = meta.toJson();
    return json;
  }
}

class EligibilityRequest {
  const EligibilityRequest({
    required this.doctorId,
  });

  factory EligibilityRequest.fromJson(Map<String, dynamic> json) => EligibilityRequest(
        doctorId: json["doctorId"] as String,
      );

  final ObjectId doctorId;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["doctorId"] = doctorId;
    return json;
  }
}

class EligibilityResponse {
  const EligibilityResponse({
    required this.canBookFree,
    this.planId,
    this.remainingCalls,
    required this.fee,
  });

  factory EligibilityResponse.fromJson(Map<String, dynamic> json) => EligibilityResponse(
        canBookFree: json["canBookFree"] as bool,
        planId: json["planId"] == null ? null : json["planId"] as String,
        remainingCalls: json["remainingCalls"] == null ? null : (json["remainingCalls"] as num).toInt(),
        fee: (json["fee"] as num).toInt(),
      );

  final bool canBookFree;
  final ObjectId? planId;
  final int? remainingCalls;
  final Paise fee;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["canBookFree"] = canBookFree;
    if (planId != null) json["planId"] = planId!;
    if (remainingCalls != null) json["remainingCalls"] = remainingCalls!;
    json["fee"] = fee;
    return json;
  }
}

class CreateConsultationRequest {
  const CreateConsultationRequest({
    required this.doctorId,
    required this.symptoms,
    this.reportIds,
    this.useFollowUpPlan,
    this.scheduledAt,
  });

  factory CreateConsultationRequest.fromJson(Map<String, dynamic> json) => CreateConsultationRequest(
        doctorId: json["doctorId"] as String,
        symptoms: json["symptoms"] as String,
        reportIds: json["reportIds"] == null ? null : (json["reportIds"] as List<dynamic>).map((dynamic e) => e as String).toList(),
        useFollowUpPlan: json["useFollowUpPlan"] == null ? null : json["useFollowUpPlan"] as bool,
        scheduledAt: json["scheduledAt"] == null ? null : json["scheduledAt"] as String,
      );

  final ObjectId doctorId;
  final String symptoms;
  final List<ObjectId>? reportIds;
  final bool? useFollowUpPlan;
  final String? scheduledAt;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["doctorId"] = doctorId;
    json["symptoms"] = symptoms;
    if (reportIds != null) json["reportIds"] = reportIds!.map((ObjectId e) => e).toList();
    if (useFollowUpPlan != null) json["useFollowUpPlan"] = useFollowUpPlan!;
    if (scheduledAt != null) json["scheduledAt"] = scheduledAt!;
    return json;
  }
}

class RejectConsultationRequest {
  const RejectConsultationRequest({
    this.reason,
  });

  factory RejectConsultationRequest.fromJson(Map<String, dynamic> json) => RejectConsultationRequest(
        reason: json["reason"] == null ? null : json["reason"] as String,
      );

  final String? reason;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    if (reason != null) json["reason"] = reason!;
    return json;
  }
}

class CancelConsultationRequest {
  const CancelConsultationRequest({
    this.reason,
  });

  factory CancelConsultationRequest.fromJson(Map<String, dynamic> json) => CancelConsultationRequest(
        reason: json["reason"] == null ? null : json["reason"] as String,
      );

  final String? reason;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    if (reason != null) json["reason"] = reason!;
    return json;
  }
}

class ReportFailureRequest {
  const ReportFailureRequest({
    required this.reason,
    this.detail,
  });

  factory ReportFailureRequest.fromJson(Map<String, dynamic> json) => ReportFailureRequest(
        reason: ConsultationFailureReason.fromWire(json["reason"] as String),
        detail: json["detail"] == null ? null : json["detail"] as String,
      );

  final ConsultationFailureReason reason;
  final String? detail;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["reason"] = reason.wire;
    if (detail != null) json["detail"] = detail!;
    return json;
  }
}

class JoinResponse {
  const JoinResponse({
    required this.channel,
    required this.token,
    required this.uid,
    required this.expiresAt,
    required this.appId,
  });

  factory JoinResponse.fromJson(Map<String, dynamic> json) => JoinResponse(
        channel: json["channel"] as String,
        token: json["token"] as String,
        uid: (json["uid"] as num).toInt(),
        expiresAt: json["expiresAt"] as String,
        appId: json["appId"] as String,
      );

  /// Equals `agoraChannel(consultationId)`.
  final String channel;
  final String token;
  /// `agoraUid(userId)` — SHA-256 of the user id, first 4 bytes as a big-endian
  /// uint32, clamped to 1..2^31-1. Both languages must agree exactly; a
  /// mismatch puts the two participants in different rooms, silently.
  final int uid;
  final String expiresAt;
  final String appId;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["channel"] = channel;
    json["token"] = token;
    json["uid"] = uid;
    json["expiresAt"] = expiresAt;
    json["appId"] = appId;
    return json;
  }
}

class Diagnosis {
  const Diagnosis({
    required this.name,
    this.code,
  });

  factory Diagnosis.fromJson(Map<String, dynamic> json) => Diagnosis(
        name: json["name"] as String,
        code: json["code"] == null ? null : json["code"] as String,
      );

  final String name;
  final String? code;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["name"] = name;
    if (code != null) json["code"] = code!;
    return json;
  }
}

class ConsultationNotes {
  const ConsultationNotes({
    required this.consultationId,
    required this.doctorId,
    this.chiefComplaint,
    this.findings,
    this.diagnosis,
    this.prakriti,
    this.notes,
    this.updatedAt,
  });

  factory ConsultationNotes.fromJson(Map<String, dynamic> json) => ConsultationNotes(
        consultationId: json["consultationId"] as String,
        doctorId: json["doctorId"] as String,
        chiefComplaint: json["chiefComplaint"] == null ? null : json["chiefComplaint"] as String,
        findings: json["findings"] == null ? null : json["findings"] as String,
        diagnosis: json["diagnosis"] == null ? null : (json["diagnosis"] as List<dynamic>).map((dynamic e) => Diagnosis.fromJson(e as Map<String, dynamic>)).toList(),
        prakriti: json["prakriti"] == null ? null : json["prakriti"] as String,
        notes: json["notes"] == null ? null : json["notes"] as String,
        updatedAt: json["updatedAt"] == null ? null : json["updatedAt"] as String,
      );

  final ObjectId consultationId;
  final ObjectId doctorId;
  final String? chiefComplaint;
  final String? findings;
  final List<Diagnosis>? diagnosis;
  /// Ayurvedic constitution.
  final String? prakriti;
  final String? notes;
  final String? updatedAt;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["consultationId"] = consultationId;
    json["doctorId"] = doctorId;
    if (chiefComplaint != null) json["chiefComplaint"] = chiefComplaint!;
    if (findings != null) json["findings"] = findings!;
    if (diagnosis != null) json["diagnosis"] = diagnosis!.map((Diagnosis e) => e.toJson()).toList();
    if (prakriti != null) json["prakriti"] = prakriti!;
    if (notes != null) json["notes"] = notes!;
    if (updatedAt != null) json["updatedAt"] = updatedAt!;
    return json;
  }
}

class ConsultationNotesInput {
  const ConsultationNotesInput({
    this.chiefComplaint,
    this.findings,
    this.diagnosis,
    this.prakriti,
    this.notes,
  });

  factory ConsultationNotesInput.fromJson(Map<String, dynamic> json) => ConsultationNotesInput(
        chiefComplaint: json["chiefComplaint"] == null ? null : json["chiefComplaint"] as String,
        findings: json["findings"] == null ? null : json["findings"] as String,
        diagnosis: json["diagnosis"] == null ? null : (json["diagnosis"] as List<dynamic>).map((dynamic e) => Diagnosis.fromJson(e as Map<String, dynamic>)).toList(),
        prakriti: json["prakriti"] == null ? null : json["prakriti"] as String,
        notes: json["notes"] == null ? null : json["notes"] as String,
      );

  final String? chiefComplaint;
  final String? findings;
  final List<Diagnosis>? diagnosis;
  final String? prakriti;
  final String? notes;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    if (chiefComplaint != null) json["chiefComplaint"] = chiefComplaint!;
    if (findings != null) json["findings"] = findings!;
    if (diagnosis != null) json["diagnosis"] = diagnosis!.map((Diagnosis e) => e.toJson()).toList();
    if (prakriti != null) json["prakriti"] = prakriti!;
    if (notes != null) json["notes"] = notes!;
    return json;
  }
}

class DiagnosisHistoryEntry {
  const DiagnosisHistoryEntry({
    required this.consultationId,
    required this.at,
    this.doctorName,
    required this.diagnosis,
  });

  factory DiagnosisHistoryEntry.fromJson(Map<String, dynamic> json) => DiagnosisHistoryEntry(
        consultationId: json["consultationId"] as String,
        at: json["at"] as String,
        doctorName: json["doctorName"] == null ? null : json["doctorName"] as String,
        diagnosis: (json["diagnosis"] as List<dynamic>).map((dynamic e) => Diagnosis.fromJson(e as Map<String, dynamic>)).toList(),
      );

  final ObjectId consultationId;
  final String at;
  final String? doctorName;
  final List<Diagnosis> diagnosis;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["consultationId"] = consultationId;
    json["at"] = at;
    if (doctorName != null) json["doctorName"] = doctorName!;
    json["diagnosis"] = diagnosis.map((Diagnosis e) => e.toJson()).toList();
    return json;
  }
}

class DiagnosisHistoryList {
  const DiagnosisHistoryList({
    required this.data,
  });

  factory DiagnosisHistoryList.fromJson(Map<String, dynamic> json) => DiagnosisHistoryList(
        data: (json["data"] as List<dynamic>).map((dynamic e) => DiagnosisHistoryEntry.fromJson(e as Map<String, dynamic>)).toList(),
      );

  final List<DiagnosisHistoryEntry> data;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["data"] = data.map((DiagnosisHistoryEntry e) => e.toJson()).toList();
    return json;
  }
}

class PrescriptionList {
  const PrescriptionList({
    required this.data,
    required this.meta,
  });

  factory PrescriptionList.fromJson(Map<String, dynamic> json) => PrescriptionList(
        data: (json["data"] as List<dynamic>).map((dynamic e) => Prescription.fromJson(e as Map<String, dynamic>)).toList(),
        meta: PaginationMeta.fromJson(json["meta"] as Map<String, dynamic>),
      );

  final List<Prescription> data;
  final PaginationMeta meta;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["data"] = data.map((Prescription e) => e.toJson()).toList();
    json["meta"] = meta.toJson();
    return json;
  }
}

class CreatePrescriptionRequest {
  const CreatePrescriptionRequest({
    required this.medicines,
    this.advice,
    this.dietAdvice,
    this.followUpAfterDays,
    this.supersedesId,
  });

  factory CreatePrescriptionRequest.fromJson(Map<String, dynamic> json) => CreatePrescriptionRequest(
        medicines: (json["medicines"] as List<dynamic>).map((dynamic e) => PrescriptionMedicine.fromJson(e as Map<String, dynamic>)).toList(),
        advice: json["advice"] == null ? null : json["advice"] as String,
        dietAdvice: json["dietAdvice"] == null ? null : json["dietAdvice"] as String,
        followUpAfterDays: json["followUpAfterDays"] == null ? null : (json["followUpAfterDays"] as num).toInt(),
        supersedesId: json["supersedesId"] == null ? null : json["supersedesId"] as String,
      );

  final List<PrescriptionMedicine> medicines;
  final String? advice;
  final String? dietAdvice;
  final int? followUpAfterDays;
  final ObjectId? supersedesId;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["medicines"] = medicines.map((PrescriptionMedicine e) => e.toJson()).toList();
    if (advice != null) json["advice"] = advice!;
    if (dietAdvice != null) json["dietAdvice"] = dietAdvice!;
    if (followUpAfterDays != null) json["followUpAfterDays"] = followUpAfterDays!;
    if (supersedesId != null) json["supersedesId"] = supersedesId!;
    return json;
  }
}

/// For a handwritten script the Vaidya photographed. `objectKey` comes from
/// `POST /uploads/sign` — not a URL, because a client-supplied URL is a client
/// pointing the record at a file of its choosing.
class UploadPrescriptionRequest {
  const UploadPrescriptionRequest({
    required this.objectKey,
    this.advice,
  });

  factory UploadPrescriptionRequest.fromJson(Map<String, dynamic> json) => UploadPrescriptionRequest(
        objectKey: json["objectKey"] as String,
        advice: json["advice"] == null ? null : json["advice"] as String,
      );

  final String objectKey;
  final String? advice;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["objectKey"] = objectKey;
    if (advice != null) json["advice"] = advice!;
    return json;
  }
}

class RegisterReportRequest {
  const RegisterReportRequest({
    required this.objectKey,
    required this.fileName,
    this.consultationId,
  });

  factory RegisterReportRequest.fromJson(Map<String, dynamic> json) => RegisterReportRequest(
        objectKey: json["objectKey"] as String,
        fileName: json["fileName"] as String,
        consultationId: json["consultationId"] == null ? null : json["consultationId"] as String,
      );

  /// From `POST /uploads/sign`. The server checks it sits under the prefix that
  /// purpose owns *and* under the caller's own folder, so a key naming another
  /// patient's report cannot be adopted.
  final String objectKey;
  final String fileName;
  final ObjectId? consultationId;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["objectKey"] = objectKey;
    json["fileName"] = fileName;
    if (consultationId != null) json["consultationId"] = consultationId!;
    return json;
  }
}

class MedicalReportList {
  const MedicalReportList({
    required this.data,
  });

  factory MedicalReportList.fromJson(Map<String, dynamic> json) => MedicalReportList(
        data: (json["data"] as List<dynamic>).map((dynamic e) => MedicalReport.fromJson(e as Map<String, dynamic>)).toList(),
      );

  final List<MedicalReport> data;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["data"] = data.map((MedicalReport e) => e.toJson()).toList();
    return json;
  }
}

class FollowUpPlan {
  const FollowUpPlan({
    required this.id,
    required this.patientId,
    required this.doctorId,
    this.doctorName,
    required this.sourceConsultationId,
    required this.totalFreeCalls,
    required this.usedFreeCalls,
    required this.expiresAt,
    required this.status,
  });

  factory FollowUpPlan.fromJson(Map<String, dynamic> json) => FollowUpPlan(
        id: json["id"] as String,
        patientId: json["patientId"] as String,
        doctorId: json["doctorId"] as String,
        doctorName: json["doctorName"] == null ? null : json["doctorName"] as String,
        sourceConsultationId: json["sourceConsultationId"] as String,
        totalFreeCalls: (json["totalFreeCalls"] as num).toInt(),
        usedFreeCalls: (json["usedFreeCalls"] as num).toInt(),
        expiresAt: json["expiresAt"] as String,
        status: FollowUpPlanStatus.fromWire(json["status"] as String),
      );

  final ObjectId id;
  final ObjectId patientId;
  final ObjectId doctorId;
  final String? doctorName;
  final ObjectId sourceConsultationId;
  final int totalFreeCalls;
  /// Incremented inside the same transaction that creates the follow-up
  /// consultation. Never incremented optimistically from a client.
  final int usedFreeCalls;
  final String expiresAt;
  final FollowUpPlanStatus status;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["id"] = id;
    json["patientId"] = patientId;
    json["doctorId"] = doctorId;
    if (doctorName != null) json["doctorName"] = doctorName!;
    json["sourceConsultationId"] = sourceConsultationId;
    json["totalFreeCalls"] = totalFreeCalls;
    json["usedFreeCalls"] = usedFreeCalls;
    json["expiresAt"] = expiresAt;
    json["status"] = status.wire;
    return json;
  }
}

class FollowUpPlanList {
  const FollowUpPlanList({
    required this.data,
  });

  factory FollowUpPlanList.fromJson(Map<String, dynamic> json) => FollowUpPlanList(
        data: (json["data"] as List<dynamic>).map((dynamic e) => FollowUpPlan.fromJson(e as Map<String, dynamic>)).toList(),
      );

  final List<FollowUpPlan> data;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["data"] = data.map((FollowUpPlan e) => e.toJson()).toList();
    return json;
  }
}

class MedicineReminderList {
  const MedicineReminderList({
    required this.data,
    required this.meta,
  });

  factory MedicineReminderList.fromJson(Map<String, dynamic> json) => MedicineReminderList(
        data: (json["data"] as List<dynamic>).map((dynamic e) => MedicineReminder.fromJson(e as Map<String, dynamic>)).toList(),
        meta: PaginationMeta.fromJson(json["meta"] as Map<String, dynamic>),
      );

  final List<MedicineReminder> data;
  final PaginationMeta meta;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["data"] = data.map((MedicineReminder e) => e.toJson()).toList();
    json["meta"] = meta.toJson();
    return json;
  }
}

class CreateMedicineReminderRequest {
  const CreateMedicineReminderRequest({
    this.prescriptionId,
    this.medicineIndex,
    this.medicineName,
    required this.times,
    this.timezone,
    this.daysOfWeek,
    required this.startsOn,
    this.endsOn,
  });

  factory CreateMedicineReminderRequest.fromJson(Map<String, dynamic> json) => CreateMedicineReminderRequest(
        prescriptionId: json["prescriptionId"] == null ? null : json["prescriptionId"] as String,
        medicineIndex: json["medicineIndex"] == null ? null : (json["medicineIndex"] as num).toInt(),
        medicineName: json["medicineName"] == null ? null : json["medicineName"] as String,
        times: (json["times"] as List<dynamic>).map((dynamic e) => e as String).toList(),
        timezone: json["timezone"] == null ? null : json["timezone"] as String,
        daysOfWeek: json["daysOfWeek"] == null ? null : (json["daysOfWeek"] as List<dynamic>).map((dynamic e) => (e as num).toInt()).toList(),
        startsOn: json["startsOn"] as String,
        endsOn: json["endsOn"] == null ? null : json["endsOn"] as String,
      );

  final ObjectId? prescriptionId;
  /// Index into `prescription.medicines`. Required when `prescriptionId` is
  /// given and rejected without it — the pair identifies one medicine and half of
  /// it identifies nothing.
  final int? medicineIndex;
  /// Required for a standalone reminder; ignored when a prescription is named.
  final String? medicineName;
  final List<String> times;
  final String? timezone;
  final List<int>? daysOfWeek;
  final String startsOn;
  final String? endsOn;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    if (prescriptionId != null) json["prescriptionId"] = prescriptionId!;
    if (medicineIndex != null) json["medicineIndex"] = medicineIndex!;
    if (medicineName != null) json["medicineName"] = medicineName!;
    json["times"] = times.map((String e) => e).toList();
    if (timezone != null) json["timezone"] = timezone!;
    if (daysOfWeek != null) json["daysOfWeek"] = daysOfWeek!.map((int e) => e).toList();
    json["startsOn"] = startsOn;
    if (endsOn != null) json["endsOn"] = endsOn!;
    return json;
  }
}

/// The patchable subset — the schedule and nothing else. `source`, `snapshot` and
/// `prescriptionId` are absent by design, so a reminder cannot be rewritten into a
/// different reminder.
class MedicineReminderInput {
  const MedicineReminderInput({
    this.times,
    this.timezone,
    this.daysOfWeek,
    this.startsOn,
    this.endsOn,
  });

  factory MedicineReminderInput.fromJson(Map<String, dynamic> json) => MedicineReminderInput(
        times: json["times"] == null ? null : (json["times"] as List<dynamic>).map((dynamic e) => e as String).toList(),
        timezone: json["timezone"] == null ? null : json["timezone"] as String,
        daysOfWeek: json["daysOfWeek"] == null ? null : (json["daysOfWeek"] as List<dynamic>).map((dynamic e) => (e as num).toInt()).toList(),
        startsOn: json["startsOn"] == null ? null : json["startsOn"] as String,
        endsOn: json["endsOn"] == null ? null : json["endsOn"] as String,
      );

  final List<String>? times;
  final String? timezone;
  final List<int>? daysOfWeek;
  final String? startsOn;
  final String? endsOn;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    if (times != null) json["times"] = times!.map((String e) => e).toList();
    if (timezone != null) json["timezone"] = timezone!;
    if (daysOfWeek != null) json["daysOfWeek"] = daysOfWeek!.map((int e) => e).toList();
    if (startsOn != null) json["startsOn"] = startsOn!;
    if (endsOn != null) json["endsOn"] = endsOn!;
    return json;
  }
}

class DoseLogList {
  const DoseLogList({
    required this.data,
    required this.meta,
  });

  factory DoseLogList.fromJson(Map<String, dynamic> json) => DoseLogList(
        data: (json["data"] as List<dynamic>).map((dynamic e) => DoseLog.fromJson(e as Map<String, dynamic>)).toList(),
        meta: PaginationMeta.fromJson(json["meta"] as Map<String, dynamic>),
      );

  final List<DoseLog> data;
  final PaginationMeta meta;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["data"] = data.map((DoseLog e) => e.toJson()).toList();
    json["meta"] = meta.toJson();
    return json;
  }
}

class LogDoseRequest {
  const LogDoseRequest({
    required this.action,
  });

  factory LogDoseRequest.fromJson(Map<String, dynamic> json) => LogDoseRequest(
        action: DoseLogAction.fromWire(json["action"] as String),
      );

  final DoseLogAction action;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["action"] = action.wire;
    return json;
  }
}

class AdherenceSummary {
  const AdherenceSummary({
    required this.from,
    required this.to,
    required this.taken,
    required this.skipped,
    required this.missed,
    required this.pending,
    this.adherencePercent,
    required this.streakDays,
  });

  factory AdherenceSummary.fromJson(Map<String, dynamic> json) => AdherenceSummary(
        from: json["from"] as String,
        to: json["to"] as String,
        taken: (json["taken"] as num).toInt(),
        skipped: (json["skipped"] as num).toInt(),
        missed: (json["missed"] as num).toInt(),
        pending: (json["pending"] as num).toInt(),
        adherencePercent: json["adherencePercent"] == null ? null : (json["adherencePercent"] as num).toInt(),
        streakDays: (json["streakDays"] as num).toInt(),
      );

  final String from;
  final String to;
  final int taken;
  final int skipped;
  final int missed;
  /// Not yet due. Excluded from the denominator — a dose whose moment has not
  /// arrived is not one that was failed.
  final int pending;
  /// `taken` over `taken + skipped + missed`, rounded. **Null when that
  /// denominator is zero**, rather than 0 or 100: showing 0% to somebody who
  /// started this morning is a number they will never trust again.
  final int? adherencePercent;
  /// Consecutive whole days, counting back from yesterday, in which every dose
  /// that came due was taken. Yesterday rather than today, so a day still in
  /// progress never breaks a streak.
  final int streakDays;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["from"] = from;
    json["to"] = to;
    json["taken"] = taken;
    json["skipped"] = skipped;
    json["missed"] = missed;
    json["pending"] = pending;
    if (adherencePercent != null) json["adherencePercent"] = adherencePercent!;
    json["streakDays"] = streakDays;
    return json;
  }
}

class Product {
  const Product({
    required this.id,
    required this.slug,
    required this.name,
    required this.brand,
    required this.category,
    this.subcategory,
    required this.sku,
    required this.form,
    this.description,
    this.indications,
    this.ingredients,
    required this.mrp,
    required this.price,
    required this.gstRate,
    this.hsnCode,
    required this.stock,
    this.lowStockThreshold,
    this.images,
    required this.requiresPrescription,
    required this.isActive,
    this.rating,
  });

  factory Product.fromJson(Map<String, dynamic> json) => Product(
        id: json["id"] as String,
        slug: json["slug"] as String,
        name: json["name"] as String,
        brand: json["brand"] as String,
        category: ProductCategory.fromWire(json["category"] as String),
        subcategory: json["subcategory"] == null ? null : json["subcategory"] as String,
        sku: json["sku"] as String,
        form: ProductForm.fromWire(json["form"] as String),
        description: json["description"] == null ? null : json["description"] as String,
        indications: json["indications"] == null ? null : (json["indications"] as List<dynamic>).map((dynamic e) => e as String).toList(),
        ingredients: json["ingredients"] == null ? null : (json["ingredients"] as List<dynamic>).map((dynamic e) => e as String).toList(),
        mrp: (json["mrp"] as num).toInt(),
        price: (json["price"] as num).toInt(),
        gstRate: (json["gstRate"] as num).toInt(),
        hsnCode: json["hsnCode"] == null ? null : json["hsnCode"] as String,
        stock: (json["stock"] as num).toInt(),
        lowStockThreshold: json["lowStockThreshold"] == null ? null : (json["lowStockThreshold"] as num).toInt(),
        images: json["images"] == null ? null : (json["images"] as List<dynamic>).map((dynamic e) => e as String).toList(),
        requiresPrescription: json["requiresPrescription"] as bool,
        isActive: json["isActive"] as bool,
        rating: json["rating"] == null ? null : DoctorRating.fromJson(json["rating"] as Map<String, dynamic>),
      );

  final ObjectId id;
  final String slug;
  final String name;
  final String brand;
  final ProductCategory category;
  final String? subcategory;
  final String sku;
  final ProductForm form;
  final String? description;
  final List<String>? indications;
  final List<String>? ingredients;
  final Paise mrp;
  final Paise price;
  /// Percent — 5, 12 or 18.
  final int gstRate;
  final String? hsnCode;
  final int stock;
  final int? lowStockThreshold;
  final List<String>? images;
  final bool requiresPrescription;
  final bool isActive;
  final DoctorRating? rating;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["id"] = id;
    json["slug"] = slug;
    json["name"] = name;
    json["brand"] = brand;
    json["category"] = category.wire;
    if (subcategory != null) json["subcategory"] = subcategory!;
    json["sku"] = sku;
    json["form"] = form.wire;
    if (description != null) json["description"] = description!;
    if (indications != null) json["indications"] = indications!.map((String e) => e).toList();
    if (ingredients != null) json["ingredients"] = ingredients!.map((String e) => e).toList();
    json["mrp"] = mrp;
    json["price"] = price;
    json["gstRate"] = gstRate;
    if (hsnCode != null) json["hsnCode"] = hsnCode!;
    json["stock"] = stock;
    if (lowStockThreshold != null) json["lowStockThreshold"] = lowStockThreshold!;
    if (images != null) json["images"] = images!.map((String e) => e).toList();
    json["requiresPrescription"] = requiresPrescription;
    json["isActive"] = isActive;
    if (rating != null) json["rating"] = rating!.toJson();
    return json;
  }
}

class ProductList {
  const ProductList({
    required this.data,
    required this.meta,
  });

  factory ProductList.fromJson(Map<String, dynamic> json) => ProductList(
        data: (json["data"] as List<dynamic>).map((dynamic e) => Product.fromJson(e as Map<String, dynamic>)).toList(),
        meta: PaginationMeta.fromJson(json["meta"] as Map<String, dynamic>),
      );

  final List<Product> data;
  final PaginationMeta meta;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["data"] = data.map((Product e) => e.toJson()).toList();
    json["meta"] = meta.toJson();
    return json;
  }
}

class ProductInput {
  const ProductInput({
    required this.name,
    required this.brand,
    required this.category,
    this.subcategory,
    required this.sku,
    required this.form,
    this.description,
    this.indications,
    this.ingredients,
    required this.mrp,
    required this.price,
    required this.gstRate,
    this.hsnCode,
    this.lowStockThreshold,
    this.images,
    this.requiresPrescription,
    this.isActive,
  });

  factory ProductInput.fromJson(Map<String, dynamic> json) => ProductInput(
        name: json["name"] as String,
        brand: json["brand"] as String,
        category: ProductCategory.fromWire(json["category"] as String),
        subcategory: json["subcategory"] == null ? null : json["subcategory"] as String,
        sku: json["sku"] as String,
        form: ProductForm.fromWire(json["form"] as String),
        description: json["description"] == null ? null : json["description"] as String,
        indications: json["indications"] == null ? null : (json["indications"] as List<dynamic>).map((dynamic e) => e as String).toList(),
        ingredients: json["ingredients"] == null ? null : (json["ingredients"] as List<dynamic>).map((dynamic e) => e as String).toList(),
        mrp: (json["mrp"] as num).toInt(),
        price: (json["price"] as num).toInt(),
        gstRate: (json["gstRate"] as num).toInt(),
        hsnCode: json["hsnCode"] == null ? null : json["hsnCode"] as String,
        lowStockThreshold: json["lowStockThreshold"] == null ? null : (json["lowStockThreshold"] as num).toInt(),
        images: json["images"] == null ? null : (json["images"] as List<dynamic>).map((dynamic e) => e as String).toList(),
        requiresPrescription: json["requiresPrescription"] == null ? null : json["requiresPrescription"] as bool,
        isActive: json["isActive"] == null ? null : json["isActive"] as bool,
      );

  final String name;
  final String brand;
  final ProductCategory category;
  final String? subcategory;
  final String sku;
  final ProductForm form;
  final String? description;
  final List<String>? indications;
  final List<String>? ingredients;
  final Paise mrp;
  final Paise price;
  final int gstRate;
  final String? hsnCode;
  final int? lowStockThreshold;
  final List<String>? images;
  final bool? requiresPrescription;
  final bool? isActive;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["name"] = name;
    json["brand"] = brand;
    json["category"] = category.wire;
    if (subcategory != null) json["subcategory"] = subcategory!;
    json["sku"] = sku;
    json["form"] = form.wire;
    if (description != null) json["description"] = description!;
    if (indications != null) json["indications"] = indications!.map((String e) => e).toList();
    if (ingredients != null) json["ingredients"] = ingredients!.map((String e) => e).toList();
    json["mrp"] = mrp;
    json["price"] = price;
    json["gstRate"] = gstRate;
    if (hsnCode != null) json["hsnCode"] = hsnCode!;
    if (lowStockThreshold != null) json["lowStockThreshold"] = lowStockThreshold!;
    if (images != null) json["images"] = images!.map((String e) => e).toList();
    if (requiresPrescription != null) json["requiresPrescription"] = requiresPrescription!;
    if (isActive != null) json["isActive"] = isActive!;
    return json;
  }
}

class StockAdjustmentRequest {
  const StockAdjustmentRequest({
    required this.delta,
    required this.note,
  });

  factory StockAdjustmentRequest.fromJson(Map<String, dynamic> json) => StockAdjustmentRequest(
        delta: (json["delta"] as num).toInt(),
        note: json["note"] as String,
      );

  /// Signed. Audited like every other mutation (spec P7).
  final int delta;
  final String note;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["delta"] = delta;
    json["note"] = note;
    return json;
  }
}

class FacetEntry {
  const FacetEntry({
    required this.value,
    required this.count,
  });

  factory FacetEntry.fromJson(Map<String, dynamic> json) => FacetEntry(
        value: json["value"] as String,
        count: (json["count"] as num).toInt(),
      );

  final String value;
  final int count;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["value"] = value;
    json["count"] = count;
    return json;
  }
}

class FacetList {
  const FacetList({
    required this.data,
  });

  factory FacetList.fromJson(Map<String, dynamic> json) => FacetList(
        data: (json["data"] as List<dynamic>).map((dynamic e) => FacetEntry.fromJson(e as Map<String, dynamic>)).toList(),
      );

  final List<FacetEntry> data;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["data"] = data.map((FacetEntry e) => e.toJson()).toList();
    return json;
  }
}

class CartItem {
  const CartItem({
    required this.productId,
    required this.name,
    required this.slug,
    this.image,
    required this.quantity,
    required this.unitPrice,
    required this.lineTotal,
    this.gstRate,
    required this.inStock,
    required this.requiresPrescription,
    this.prescriptionSatisfied,
  });

  factory CartItem.fromJson(Map<String, dynamic> json) => CartItem(
        productId: json["productId"] as String,
        name: json["name"] as String,
        slug: json["slug"] as String,
        image: json["image"] == null ? null : json["image"] as String,
        quantity: (json["quantity"] as num).toInt(),
        unitPrice: (json["unitPrice"] as num).toInt(),
        lineTotal: (json["lineTotal"] as num).toInt(),
        gstRate: json["gstRate"] == null ? null : (json["gstRate"] as num).toInt(),
        inStock: json["inStock"] as bool,
        requiresPrescription: json["requiresPrescription"] as bool,
        prescriptionSatisfied: json["prescriptionSatisfied"] == null ? null : json["prescriptionSatisfied"] as bool,
      );

  final ObjectId productId;
  final String name;
  final String slug;
  final String? image;
  final int quantity;
  final Paise unitPrice;
  final Paise lineTotal;
  final int? gstRate;
  final bool inStock;
  final bool requiresPrescription;
  final bool? prescriptionSatisfied;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["productId"] = productId;
    json["name"] = name;
    json["slug"] = slug;
    if (image != null) json["image"] = image!;
    json["quantity"] = quantity;
    json["unitPrice"] = unitPrice;
    json["lineTotal"] = lineTotal;
    if (gstRate != null) json["gstRate"] = gstRate!;
    json["inStock"] = inStock;
    json["requiresPrescription"] = requiresPrescription;
    if (prescriptionSatisfied != null) json["prescriptionSatisfied"] = prescriptionSatisfied!;
    return json;
  }
}

class Cart {
  const Cart({
    required this.items,
    required this.subtotal,
    this.prescriptionId,
    this.updatedAt,
  });

  factory Cart.fromJson(Map<String, dynamic> json) => Cart(
        items: (json["items"] as List<dynamic>).map((dynamic e) => CartItem.fromJson(e as Map<String, dynamic>)).toList(),
        subtotal: (json["subtotal"] as num).toInt(),
        prescriptionId: json["prescriptionId"] == null ? null : json["prescriptionId"] as String,
        updatedAt: json["updatedAt"] == null ? null : json["updatedAt"] as String,
      );

  final List<CartItem> items;
  final Paise subtotal;
  final ObjectId? prescriptionId;
  final String? updatedAt;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["items"] = items.map((CartItem e) => e.toJson()).toList();
    json["subtotal"] = subtotal;
    if (prescriptionId != null) json["prescriptionId"] = prescriptionId!;
    if (updatedAt != null) json["updatedAt"] = updatedAt!;
    return json;
  }
}

class CartItemInput {
  const CartItemInput({
    required this.productId,
    required this.quantity,
  });

  factory CartItemInput.fromJson(Map<String, dynamic> json) => CartItemInput(
        productId: json["productId"] as String,
        quantity: (json["quantity"] as num).toInt(),
      );

  final ObjectId productId;
  final int quantity;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["productId"] = productId;
    json["quantity"] = quantity;
    return json;
  }
}

class CartItemQuantityInput {
  const CartItemQuantityInput({
    required this.quantity,
  });

  factory CartItemQuantityInput.fromJson(Map<String, dynamic> json) => CartItemQuantityInput(
        quantity: (json["quantity"] as num).toInt(),
      );

  final int quantity;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["quantity"] = quantity;
    return json;
  }
}

class CheckoutQuoteRequest {
  const CheckoutQuoteRequest({
    required this.addressId,
  });

  factory CheckoutQuoteRequest.fromJson(Map<String, dynamic> json) => CheckoutQuoteRequest(
        addressId: json["addressId"] as String,
      );

  final ObjectId addressId;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["addressId"] = addressId;
    return json;
  }
}

class CheckoutQuote {
  const CheckoutQuote({
    required this.amounts,
    required this.freeDeliveryThreshold,
    this.blockedItems,
  });

  factory CheckoutQuote.fromJson(Map<String, dynamic> json) => CheckoutQuote(
        amounts: OrderAmounts.fromJson(json["amounts"] as Map<String, dynamic>),
        freeDeliveryThreshold: (json["freeDeliveryThreshold"] as num).toInt(),
        blockedItems: json["blockedItems"] == null ? null : (json["blockedItems"] as List<dynamic>).map((dynamic e) => CartItem.fromJson(e as Map<String, dynamic>)).toList(),
      );

  final OrderAmounts amounts;
  final Paise freeDeliveryThreshold;
  /// Items that cannot be ordered — out of stock or prescription-gated.
  final List<CartItem>? blockedItems;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["amounts"] = amounts.toJson();
    json["freeDeliveryThreshold"] = freeDeliveryThreshold;
    if (blockedItems != null) json["blockedItems"] = blockedItems!.map((CartItem e) => e.toJson()).toList();
    return json;
  }
}

class CheckoutOrderRequest {
  const CheckoutOrderRequest({
    required this.addressId,
    this.prescriptionId,
  });

  factory CheckoutOrderRequest.fromJson(Map<String, dynamic> json) => CheckoutOrderRequest(
        addressId: json["addressId"] as String,
        prescriptionId: json["prescriptionId"] == null ? null : json["prescriptionId"] as String,
      );

  final ObjectId addressId;
  final ObjectId? prescriptionId;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["addressId"] = addressId;
    if (prescriptionId != null) json["prescriptionId"] = prescriptionId!;
    return json;
  }
}

class PaymentOrderResponse {
  const PaymentOrderResponse({
    required this.razorpayOrderId,
    required this.amount,
    required this.currency,
    required this.keyId,
    required this.sandbox,
  });

  factory PaymentOrderResponse.fromJson(Map<String, dynamic> json) => PaymentOrderResponse(
        razorpayOrderId: json["razorpayOrderId"] as String,
        amount: (json["amount"] as num).toInt(),
        currency: json["currency"] as String,
        keyId: json["keyId"] as String,
        sandbox: json["sandbox"] as bool,
      );

  final String razorpayOrderId;
  final Paise amount;
  final String currency;
  /// Publishable key for the client SDK. Never the secret.
  final String keyId;
  /// True when the order was minted by the local payment sandbox rather than
  /// Razorpay. The client must not open Checkout for these orders.
  final bool sandbox;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["razorpayOrderId"] = razorpayOrderId;
    json["amount"] = amount;
    json["currency"] = currency;
    json["keyId"] = keyId;
    json["sandbox"] = sandbox;
    return json;
  }
}

class CheckoutOrderResponse {
  const CheckoutOrderResponse({
    required this.order,
    required this.payment,
  });

  factory CheckoutOrderResponse.fromJson(Map<String, dynamic> json) => CheckoutOrderResponse(
        order: Order.fromJson(json["order"] as Map<String, dynamic>),
        payment: PaymentOrderResponse.fromJson(json["payment"] as Map<String, dynamic>),
      );

  final Order order;
  final PaymentOrderResponse payment;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["order"] = order.toJson();
    json["payment"] = payment.toJson();
    return json;
  }
}

class OrderList {
  const OrderList({
    required this.data,
    required this.meta,
  });

  factory OrderList.fromJson(Map<String, dynamic> json) => OrderList(
        data: (json["data"] as List<dynamic>).map((dynamic e) => Order.fromJson(e as Map<String, dynamic>)).toList(),
        meta: PaginationMeta.fromJson(json["meta"] as Map<String, dynamic>),
      );

  final List<Order> data;
  final PaginationMeta meta;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["data"] = data.map((Order e) => e.toJson()).toList();
    json["meta"] = meta.toJson();
    return json;
  }
}

class CancelOrderRequest {
  const CancelOrderRequest({
    this.reason,
  });

  factory CancelOrderRequest.fromJson(Map<String, dynamic> json) => CancelOrderRequest(
        reason: json["reason"] == null ? null : json["reason"] as String,
      );

  final String? reason;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    if (reason != null) json["reason"] = reason!;
    return json;
  }
}

class UpdateOrderStatusRequest {
  const UpdateOrderStatusRequest({
    required this.status,
    this.note,
    this.partner,
    this.awb,
    this.trackingUrl,
    this.estimatedAt,
  });

  factory UpdateOrderStatusRequest.fromJson(Map<String, dynamic> json) => UpdateOrderStatusRequest(
        status: OrderStatus.fromWire(json["status"] as String),
        note: json["note"] == null ? null : json["note"] as String,
        partner: json["partner"] == null ? null : json["partner"] as String,
        awb: json["awb"] == null ? null : json["awb"] as String,
        trackingUrl: json["trackingUrl"] == null ? null : json["trackingUrl"] as String,
        estimatedAt: json["estimatedAt"] == null ? null : json["estimatedAt"] as String,
      );

  final OrderStatus status;
  final String? note;
  final String? partner;
  final String? awb;
  final String? trackingUrl;
  final String? estimatedAt;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["status"] = status.wire;
    if (note != null) json["note"] = note!;
    if (partner != null) json["partner"] = partner!;
    if (awb != null) json["awb"] = awb!;
    if (trackingUrl != null) json["trackingUrl"] = trackingUrl!;
    if (estimatedAt != null) json["estimatedAt"] = estimatedAt!;
    return json;
  }
}

class CreatePaymentOrderRequest {
  const CreatePaymentOrderRequest({
    required this.purpose,
    required this.refId,
  });

  factory CreatePaymentOrderRequest.fromJson(Map<String, dynamic> json) => CreatePaymentOrderRequest(
        purpose: ConsultationPaymentPurpose.fromWire(json["purpose"] as String),
        refId: json["refId"] as String,
      );

  final ConsultationPaymentPurpose purpose;
  final ObjectId refId;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["purpose"] = purpose.wire;
    json["refId"] = refId;
    return json;
  }
}

class VerifyPaymentRequest {
  const VerifyPaymentRequest({
    required this.razorpayOrderId,
    required this.razorpayPaymentId,
    required this.razorpaySignature,
  });

  factory VerifyPaymentRequest.fromJson(Map<String, dynamic> json) => VerifyPaymentRequest(
        razorpayOrderId: json["razorpayOrderId"] as String,
        razorpayPaymentId: json["razorpayPaymentId"] as String,
        razorpaySignature: json["razorpaySignature"] as String,
      );

  final String razorpayOrderId;
  final String razorpayPaymentId;
  final String razorpaySignature;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["razorpayOrderId"] = razorpayOrderId;
    json["razorpayPaymentId"] = razorpayPaymentId;
    json["razorpaySignature"] = razorpaySignature;
    return json;
  }
}

class SimulateSandboxPaymentCaptureRequest {
  const SimulateSandboxPaymentCaptureRequest({
    required this.razorpayOrderId,
  });

  factory SimulateSandboxPaymentCaptureRequest.fromJson(Map<String, dynamic> json) => SimulateSandboxPaymentCaptureRequest(
        razorpayOrderId: json["razorpayOrderId"] as String,
      );

  final String razorpayOrderId;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["razorpayOrderId"] = razorpayOrderId;
    return json;
  }
}

class VerifyPaymentResponse {
  const VerifyPaymentResponse({
    required this.signatureValid,
    required this.status,
    this.awaitingWebhook,
  });

  factory VerifyPaymentResponse.fromJson(Map<String, dynamic> json) => VerifyPaymentResponse(
        signatureValid: json["signatureValid"] as bool,
        status: PaymentStatus.fromWire(json["status"] as String),
        awaitingWebhook: json["awaitingWebhook"] == null ? null : json["awaitingWebhook"] as bool,
      );

  final bool signatureValid;
  final PaymentStatus status;
  /// True when the signature checks out but the webhook has not landed yet.
  /// The client shows "confirming payment" and polls; it does not assume paid.
  final bool? awaitingWebhook;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["signatureValid"] = signatureValid;
    json["status"] = status.wire;
    if (awaitingWebhook != null) json["awaitingWebhook"] = awaitingWebhook!;
    return json;
  }
}

class Payment {
  const Payment({
    required this.id,
    required this.purpose,
    required this.userId,
    this.consultationId,
    this.orderId,
    required this.amount,
    required this.currency,
    required this.razorpayOrderId,
    this.razorpayPaymentId,
    required this.status,
    this.method,
    this.createdAt,
  });

  factory Payment.fromJson(Map<String, dynamic> json) => Payment(
        id: json["id"] as String,
        purpose: PaymentPurpose.fromWire(json["purpose"] as String),
        userId: json["userId"] as String,
        consultationId: json["consultationId"] == null ? null : json["consultationId"] as String,
        orderId: json["orderId"] == null ? null : json["orderId"] as String,
        amount: (json["amount"] as num).toInt(),
        currency: json["currency"] as String,
        razorpayOrderId: json["razorpayOrderId"] as String,
        razorpayPaymentId: json["razorpayPaymentId"] == null ? null : json["razorpayPaymentId"] as String,
        status: PaymentStatus.fromWire(json["status"] as String),
        method: json["method"] == null ? null : json["method"] as String,
        createdAt: json["createdAt"] == null ? null : json["createdAt"] as String,
      );

  final ObjectId id;
  final PaymentPurpose purpose;
  final ObjectId userId;
  final ObjectId? consultationId;
  final ObjectId? orderId;
  final Paise amount;
  final String currency;
  final String razorpayOrderId;
  final String? razorpayPaymentId;
  final PaymentStatus status;
  final String? method;
  final String? createdAt;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["id"] = id;
    json["purpose"] = purpose.wire;
    json["userId"] = userId;
    if (consultationId != null) json["consultationId"] = consultationId!;
    if (orderId != null) json["orderId"] = orderId!;
    json["amount"] = amount;
    json["currency"] = currency;
    json["razorpayOrderId"] = razorpayOrderId;
    if (razorpayPaymentId != null) json["razorpayPaymentId"] = razorpayPaymentId!;
    json["status"] = status.wire;
    if (method != null) json["method"] = method!;
    if (createdAt != null) json["createdAt"] = createdAt!;
    return json;
  }
}

/// Only the envelope is modelled — the payload is passed through to the Razorpay
/// SDK types on the server. Both clients need the event names, not the payload.
class RazorpayWebhookEvent {
  const RazorpayWebhookEvent({
    required this.event,
    this.payload,
  });

  factory RazorpayWebhookEvent.fromJson(Map<String, dynamic> json) => RazorpayWebhookEvent(
        event: RazorpayEventType.fromWire(json["event"] as String),
        payload: json["payload"] == null ? null : Map<String, dynamic>.from(json["payload"] as Map),
      );

  final RazorpayEventType event;
  final Map<String, dynamic>? payload;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["event"] = event.wire;
    if (payload != null) json["payload"] = payload!;
    return json;
  }
}

class Refund {
  const Refund({
    required this.id,
    required this.paymentId,
    this.consultationId,
    this.orderId,
    required this.amount,
    required this.reason,
    this.razorpayRefundId,
    required this.status,
    this.createdAt,
  });

  factory Refund.fromJson(Map<String, dynamic> json) => Refund(
        id: json["id"] as String,
        paymentId: json["paymentId"] as String,
        consultationId: json["consultationId"] == null ? null : json["consultationId"] as String,
        orderId: json["orderId"] == null ? null : json["orderId"] as String,
        amount: (json["amount"] as num).toInt(),
        reason: RefundReason.fromWire(json["reason"] as String),
        razorpayRefundId: json["razorpayRefundId"] == null ? null : json["razorpayRefundId"] as String,
        status: RefundStatus.fromWire(json["status"] as String),
        createdAt: json["createdAt"] == null ? null : json["createdAt"] as String,
      );

  final ObjectId id;
  final ObjectId paymentId;
  final ObjectId? consultationId;
  final ObjectId? orderId;
  final Paise amount;
  final RefundReason reason;
  final String? razorpayRefundId;
  final RefundStatus status;
  final String? createdAt;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["id"] = id;
    json["paymentId"] = paymentId;
    if (consultationId != null) json["consultationId"] = consultationId!;
    if (orderId != null) json["orderId"] = orderId!;
    json["amount"] = amount;
    json["reason"] = reason.wire;
    if (razorpayRefundId != null) json["razorpayRefundId"] = razorpayRefundId!;
    json["status"] = status.wire;
    if (createdAt != null) json["createdAt"] = createdAt!;
    return json;
  }
}

class CreateRefundRequest {
  const CreateRefundRequest({
    required this.paymentId,
    required this.amount,
    required this.reason,
    this.note,
  });

  factory CreateRefundRequest.fromJson(Map<String, dynamic> json) => CreateRefundRequest(
        paymentId: json["paymentId"] as String,
        amount: (json["amount"] as num).toInt(),
        reason: RefundReason.fromWire(json["reason"] as String),
        note: json["note"] == null ? null : json["note"] as String,
      );

  final ObjectId paymentId;
  final Paise amount;
  final RefundReason reason;
  final String? note;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["paymentId"] = paymentId;
    json["amount"] = amount;
    json["reason"] = reason.wire;
    if (note != null) json["note"] = note!;
    return json;
  }
}

class Review {
  const Review({
    required this.id,
    required this.doctorId,
    this.patientId,
    this.patientName,
    required this.consultationId,
    required this.rating,
    this.text,
    required this.status,
    required this.createdAt,
  });

  factory Review.fromJson(Map<String, dynamic> json) => Review(
        id: json["id"] as String,
        doctorId: json["doctorId"] as String,
        patientId: json["patientId"] == null ? null : json["patientId"] as String,
        patientName: json["patientName"] == null ? null : json["patientName"] as String,
        consultationId: json["consultationId"] as String,
        rating: (json["rating"] as num).toInt(),
        text: json["text"] == null ? null : json["text"] as String,
        status: ReviewStatus.fromWire(json["status"] as String),
        createdAt: json["createdAt"] as String,
      );

  final ObjectId id;
  final ObjectId doctorId;
  final ObjectId? patientId;
  final String? patientName;
  final ObjectId consultationId;
  final int rating;
  final String? text;
  final ReviewStatus status;
  final String createdAt;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["id"] = id;
    json["doctorId"] = doctorId;
    if (patientId != null) json["patientId"] = patientId!;
    if (patientName != null) json["patientName"] = patientName!;
    json["consultationId"] = consultationId;
    json["rating"] = rating;
    if (text != null) json["text"] = text!;
    json["status"] = status.wire;
    json["createdAt"] = createdAt;
    return json;
  }
}

class ReviewList {
  const ReviewList({
    required this.data,
    required this.meta,
  });

  factory ReviewList.fromJson(Map<String, dynamic> json) => ReviewList(
        data: (json["data"] as List<dynamic>).map((dynamic e) => Review.fromJson(e as Map<String, dynamic>)).toList(),
        meta: PaginationMeta.fromJson(json["meta"] as Map<String, dynamic>),
      );

  final List<Review> data;
  final PaginationMeta meta;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["data"] = data.map((Review e) => e.toJson()).toList();
    json["meta"] = meta.toJson();
    return json;
  }
}

class CreateReviewRequest {
  const CreateReviewRequest({
    required this.rating,
    this.text,
  });

  factory CreateReviewRequest.fromJson(Map<String, dynamic> json) => CreateReviewRequest(
        rating: (json["rating"] as num).toInt(),
        text: json["text"] == null ? null : json["text"] as String,
      );

  final int rating;
  final String? text;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["rating"] = rating;
    if (text != null) json["text"] = text!;
    return json;
  }
}

class ModerateReviewRequest {
  const ModerateReviewRequest({
    required this.status,
    this.note,
  });

  factory ModerateReviewRequest.fromJson(Map<String, dynamic> json) => ModerateReviewRequest(
        status: ReviewStatus.fromWire(json["status"] as String),
        note: json["note"] == null ? null : json["note"] as String,
      );

  final ReviewStatus status;
  final String? note;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["status"] = status.wire;
    if (note != null) json["note"] = note!;
    return json;
  }
}

class NotificationList {
  const NotificationList({
    required this.data,
    required this.meta,
    this.unread,
  });

  factory NotificationList.fromJson(Map<String, dynamic> json) => NotificationList(
        data: (json["data"] as List<dynamic>).map((dynamic e) => Notification.fromJson(e as Map<String, dynamic>)).toList(),
        meta: PaginationMeta.fromJson(json["meta"] as Map<String, dynamic>),
        unread: json["unread"] == null ? null : (json["unread"] as num).toInt(),
      );

  final List<Notification> data;
  final PaginationMeta meta;
  /// The badge count, so a client need not fetch every page to know it.
  final int? unread;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["data"] = data.map((Notification e) => e.toJson()).toList();
    json["meta"] = meta.toJson();
    if (unread != null) json["unread"] = unread!;
    return json;
  }
}

/// Omit `notificationId` to mark everything read.
class MarkReadRequest {
  const MarkReadRequest({
    this.notificationId,
  });

  factory MarkReadRequest.fromJson(Map<String, dynamic> json) => MarkReadRequest(
        notificationId: json["notificationId"] == null ? null : json["notificationId"] as String,
      );

  final ObjectId? notificationId;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    if (notificationId != null) json["notificationId"] = notificationId!;
    return json;
  }
}

class NotificationPreferences {
  const NotificationPreferences({
    required this.preferences,
  });

  factory NotificationPreferences.fromJson(Map<String, dynamic> json) => NotificationPreferences(
        preferences: Map<String, dynamic>.from(json["preferences"] as Map),
      );

  /// Notification type → the channels it may use. A type that is absent uses
  /// its defaults. Transactional types appear here read-only: they are listed
  /// so a client can show them greyed out rather than hiding the fact that they
  /// are sent at all.
  final Map<String, dynamic> preferences;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["preferences"] = preferences;
    return json;
  }
}

class NotificationPreferenceInput {
  const NotificationPreferenceInput({
    required this.type,
    required this.channels,
  });

  factory NotificationPreferenceInput.fromJson(Map<String, dynamic> json) => NotificationPreferenceInput(
        type: json["type"] as String,
        channels: (json["channels"] as List<dynamic>).map((dynamic e) => NotificationChannel.fromWire(e as String)).toList(),
      );

  final String type;
  final List<NotificationChannel> channels;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["type"] = type;
    json["channels"] = channels.map((NotificationChannel e) => e.wire).toList();
    return json;
  }
}

class AuditLog {
  const AuditLog({
    required this.id,
    this.actorId,
    required this.actorRole,
    required this.action,
    required this.entityType,
    required this.entityId,
    required this.createdAt,
  });

  factory AuditLog.fromJson(Map<String, dynamic> json) => AuditLog(
        id: json["id"] as String,
        actorId: json["actorId"] == null ? null : json["actorId"] as String,
        actorRole: json["actorRole"] as String,
        action: json["action"] as String,
        entityType: json["entityType"] as String,
        entityId: json["entityId"] as String,
        createdAt: json["createdAt"] as String,
      );

  final ObjectId id;
  final ObjectId? actorId;
  final String actorRole;
  /// e.g. prescription.issued, fee.approved, refund.initiated
  final String action;
  final String entityType;
  final ObjectId entityId;
  final String createdAt;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["id"] = id;
    if (actorId != null) json["actorId"] = actorId!;
    json["actorRole"] = actorRole;
    json["action"] = action;
    json["entityType"] = entityType;
    json["entityId"] = entityId;
    json["createdAt"] = createdAt;
    return json;
  }
}

class AuditLogList {
  const AuditLogList({
    required this.data,
    required this.meta,
  });

  factory AuditLogList.fromJson(Map<String, dynamic> json) => AuditLogList(
        data: (json["data"] as List<dynamic>).map((dynamic e) => AuditLog.fromJson(e as Map<String, dynamic>)).toList(),
        meta: PaginationMeta.fromJson(json["meta"] as Map<String, dynamic>),
      );

  final List<AuditLog> data;
  final PaginationMeta meta;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["data"] = data.map((AuditLog e) => e.toJson()).toList();
    json["meta"] = meta.toJson();
    return json;
  }
}

class PublicSettings {
  const PublicSettings({
    required this.supportPhone,
    required this.supportEmail,
    required this.deliveryFee,
    required this.freeDeliveryThreshold,
    required this.emergencyDisclaimer,
  });

  factory PublicSettings.fromJson(Map<String, dynamic> json) => PublicSettings(
        supportPhone: json["supportPhone"] as String,
        supportEmail: json["supportEmail"] as String,
        deliveryFee: (json["deliveryFee"] as num).toInt(),
        freeDeliveryThreshold: (json["freeDeliveryThreshold"] as num).toInt(),
        emergencyDisclaimer: json["emergencyDisclaimer"] as String,
      );

  final String supportPhone;
  final String supportEmail;
  final Paise deliveryFee;
  final Paise freeDeliveryThreshold;
  /// Shown in the booking flow, not only the footer (spec Section 8).
  final String emergencyDisclaimer;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["supportPhone"] = supportPhone;
    json["supportEmail"] = supportEmail;
    json["deliveryFee"] = deliveryFee;
    json["freeDeliveryThreshold"] = freeDeliveryThreshold;
    json["emergencyDisclaimer"] = emergencyDisclaimer;
    return json;
  }
}

class Settings {
  const Settings({
    required this.supportPhone,
    required this.supportEmail,
    required this.deliveryFee,
    required this.freeDeliveryThreshold,
    required this.emergencyDisclaimer,
    required this.followUpPlanDays,
    required this.followUpFreeCalls,
    required this.consultationTimeoutSeconds,
    required this.platformCommissionBps,
  });

  factory Settings.fromJson(Map<String, dynamic> json) => Settings(
        supportPhone: json["supportPhone"] as String,
        supportEmail: json["supportEmail"] as String,
        deliveryFee: (json["deliveryFee"] as num).toInt(),
        freeDeliveryThreshold: (json["freeDeliveryThreshold"] as num).toInt(),
        emergencyDisclaimer: json["emergencyDisclaimer"] as String,
        followUpPlanDays: (json["followUpPlanDays"] as num).toInt(),
        followUpFreeCalls: (json["followUpFreeCalls"] as num).toInt(),
        consultationTimeoutSeconds: (json["consultationTimeoutSeconds"] as num).toInt(),
        platformCommissionBps: (json["platformCommissionBps"] as num).toInt(),
      );

  final String supportPhone;
  final String supportEmail;
  final Paise deliveryFee;
  final Paise freeDeliveryThreshold;
  final String emergencyDisclaimer;
  final int followUpPlanDays;
  final int followUpFreeCalls;
  final int consultationTimeoutSeconds;
  final Bps platformCommissionBps;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["supportPhone"] = supportPhone;
    json["supportEmail"] = supportEmail;
    json["deliveryFee"] = deliveryFee;
    json["freeDeliveryThreshold"] = freeDeliveryThreshold;
    json["emergencyDisclaimer"] = emergencyDisclaimer;
    json["followUpPlanDays"] = followUpPlanDays;
    json["followUpFreeCalls"] = followUpFreeCalls;
    json["consultationTimeoutSeconds"] = consultationTimeoutSeconds;
    json["platformCommissionBps"] = platformCommissionBps;
    return json;
  }
}

/// Every field an admin may change. **`emergencyDisclaimer` is deliberately absent**
/// — it is regulatory copy under the Telemedicine Practice Guidelines 2020, it is
/// translated with the rest of the UI, and softening it should be a reviewed code
/// change rather than a text box. It is returned by `Settings` so both clients show
/// one wording; it is not accepted here.
class SettingsInput {
  const SettingsInput({
    this.supportPhone,
    this.supportEmail,
    this.deliveryFee,
    this.freeDeliveryThreshold,
    this.followUpPlanDays,
    this.followUpFreeCalls,
    this.consultationTimeoutSeconds,
    this.platformCommissionBps,
  });

  factory SettingsInput.fromJson(Map<String, dynamic> json) => SettingsInput(
        supportPhone: json["supportPhone"] == null ? null : json["supportPhone"] as String,
        supportEmail: json["supportEmail"] == null ? null : json["supportEmail"] as String,
        deliveryFee: json["deliveryFee"] == null ? null : (json["deliveryFee"] as num).toInt(),
        freeDeliveryThreshold: json["freeDeliveryThreshold"] == null ? null : (json["freeDeliveryThreshold"] as num).toInt(),
        followUpPlanDays: json["followUpPlanDays"] == null ? null : (json["followUpPlanDays"] as num).toInt(),
        followUpFreeCalls: json["followUpFreeCalls"] == null ? null : (json["followUpFreeCalls"] as num).toInt(),
        consultationTimeoutSeconds: json["consultationTimeoutSeconds"] == null ? null : (json["consultationTimeoutSeconds"] as num).toInt(),
        platformCommissionBps: json["platformCommissionBps"] == null ? null : (json["platformCommissionBps"] as num).toInt(),
      );

  final String? supportPhone;
  final String? supportEmail;
  final Paise? deliveryFee;
  final Paise? freeDeliveryThreshold;
  final int? followUpPlanDays;
  final int? followUpFreeCalls;
  final int? consultationTimeoutSeconds;
  final Bps? platformCommissionBps;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    if (supportPhone != null) json["supportPhone"] = supportPhone!;
    if (supportEmail != null) json["supportEmail"] = supportEmail!;
    if (deliveryFee != null) json["deliveryFee"] = deliveryFee!;
    if (freeDeliveryThreshold != null) json["freeDeliveryThreshold"] = freeDeliveryThreshold!;
    if (followUpPlanDays != null) json["followUpPlanDays"] = followUpPlanDays!;
    if (followUpFreeCalls != null) json["followUpFreeCalls"] = followUpFreeCalls!;
    if (consultationTimeoutSeconds != null) json["consultationTimeoutSeconds"] = consultationTimeoutSeconds!;
    if (platformCommissionBps != null) json["platformCommissionBps"] = platformCommissionBps!;
    return json;
  }
}

class AdminDashboard {
  const AdminDashboard({
    required this.consultationsToday,
    required this.ordersToday,
    required this.revenueToday,
    required this.pendingVerifications,
    required this.lowStockCount,
    this.stuckConsultations,
  });

  factory AdminDashboard.fromJson(Map<String, dynamic> json) => AdminDashboard(
        consultationsToday: (json["consultationsToday"] as num).toInt(),
        ordersToday: (json["ordersToday"] as num).toInt(),
        revenueToday: (json["revenueToday"] as num).toInt(),
        pendingVerifications: (json["pendingVerifications"] as num).toInt(),
        lowStockCount: (json["lowStockCount"] as num).toInt(),
        stuckConsultations: json["stuckConsultations"] == null ? null : (json["stuckConsultations"] as num).toInt(),
      );

  final int consultationsToday;
  final int ordersToday;
  final Paise revenueToday;
  final int pendingVerifications;
  final int lowStockCount;
  final int? stuckConsultations;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["consultationsToday"] = consultationsToday;
    json["ordersToday"] = ordersToday;
    json["revenueToday"] = revenueToday;
    json["pendingVerifications"] = pendingVerifications;
    json["lowStockCount"] = lowStockCount;
    if (stuckConsultations != null) json["stuckConsultations"] = stuckConsultations!;
    return json;
  }
}

class AdminCreateDoctorRequest {
  const AdminCreateDoctorRequest({
    required this.name,
    required this.phone,
    this.email,
    required this.registrationNumber,
    required this.registrationCouncil,
    this.qualifications,
    this.specialisations,
    this.languages,
    this.experienceYears,
    this.city,
    this.state,
    required this.consultationFee,
  });

  factory AdminCreateDoctorRequest.fromJson(Map<String, dynamic> json) => AdminCreateDoctorRequest(
        name: json["name"] as String,
        phone: json["phone"] as String,
        email: json["email"] == null ? null : json["email"] as String,
        registrationNumber: json["registrationNumber"] as String,
        registrationCouncil: json["registrationCouncil"] as String,
        qualifications: json["qualifications"] == null ? null : (json["qualifications"] as List<dynamic>).map((dynamic e) => e as String).toList(),
        specialisations: json["specialisations"] == null ? null : (json["specialisations"] as List<dynamic>).map((dynamic e) => e as String).toList(),
        languages: json["languages"] == null ? null : (json["languages"] as List<dynamic>).map((dynamic e) => e as String).toList(),
        experienceYears: json["experienceYears"] == null ? null : (json["experienceYears"] as num).toInt(),
        city: json["city"] == null ? null : json["city"] as String,
        state: json["state"] == null ? null : json["state"] as String,
        consultationFee: (json["consultationFee"] as num).toInt(),
      );

  final String name;
  final String phone;
  final String? email;
  final String registrationNumber;
  final String registrationCouncil;
  final List<String>? qualifications;
  final List<String>? specialisations;
  final List<String>? languages;
  final int? experienceYears;
  final String? city;
  final String? state;
  final Paise consultationFee;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["name"] = name;
    json["phone"] = phone;
    if (email != null) json["email"] = email!;
    json["registrationNumber"] = registrationNumber;
    json["registrationCouncil"] = registrationCouncil;
    if (qualifications != null) json["qualifications"] = qualifications!.map((String e) => e).toList();
    if (specialisations != null) json["specialisations"] = specialisations!.map((String e) => e).toList();
    if (languages != null) json["languages"] = languages!.map((String e) => e).toList();
    if (experienceYears != null) json["experienceYears"] = experienceYears!;
    if (city != null) json["city"] = city!;
    if (state != null) json["state"] = state!;
    json["consultationFee"] = consultationFee;
    return json;
  }
}

class AdminUpdateDoctorRequest {
  const AdminUpdateDoctorRequest({
    this.verificationStatus,
    this.note,
    this.userStatus,
    this.registrationNumber,
    this.registrationCouncil,
  });

  factory AdminUpdateDoctorRequest.fromJson(Map<String, dynamic> json) => AdminUpdateDoctorRequest(
        verificationStatus: json["verificationStatus"] == null ? null : VerificationStatus.fromWire(json["verificationStatus"] as String),
        note: json["note"] == null ? null : json["note"] as String,
        userStatus: json["userStatus"] == null ? null : UserStatus.fromWire(json["userStatus"] as String),
        registrationNumber: json["registrationNumber"] == null ? null : json["registrationNumber"] as String,
        registrationCouncil: json["registrationCouncil"] == null ? null : json["registrationCouncil"] as String,
      );

  final VerificationStatus? verificationStatus;
  final String? note;
  final UserStatus? userStatus;
  /// Set when verifying an application that had no AYUSH number yet.
  final String? registrationNumber;
  final String? registrationCouncil;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    if (verificationStatus != null) json["verificationStatus"] = verificationStatus!.wire;
    if (note != null) json["note"] = note!;
    if (userStatus != null) json["userStatus"] = userStatus!.wire;
    if (registrationNumber != null) json["registrationNumber"] = registrationNumber!;
    if (registrationCouncil != null) json["registrationCouncil"] = registrationCouncil!;
    return json;
  }
}

class AdminNoteRequest {
  const AdminNoteRequest({
    this.note,
  });

  factory AdminNoteRequest.fromJson(Map<String, dynamic> json) => AdminNoteRequest(
        note: json["note"] == null ? null : json["note"] as String,
      );

  final String? note;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    if (note != null) json["note"] = note!;
    return json;
  }
}

class AnalyticsPoint {
  const AnalyticsPoint({
    required this.label,
    required this.value,
  });

  factory AnalyticsPoint.fromJson(Map<String, dynamic> json) => AnalyticsPoint(
        label: json["label"] as String,
        value: (json["value"] as num).toDouble(),
      );

  final String label;
  final double value;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["label"] = label;
    json["value"] = value;
    return json;
  }
}

class AnalyticsReport {
  const AnalyticsReport({
    required this.metric,
    required this.total,
    required this.series,
  });

  factory AnalyticsReport.fromJson(Map<String, dynamic> json) => AnalyticsReport(
        metric: AnalyticsMetric.fromWire(json["metric"] as String),
        total: (json["total"] as num).toDouble(),
        series: (json["series"] as List<dynamic>).map((dynamic e) => AnalyticsPoint.fromJson(e as Map<String, dynamic>)).toList(),
      );

  final AnalyticsMetric metric;
  final double total;
  final List<AnalyticsPoint> series;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["metric"] = metric.wire;
    json["total"] = total;
    json["series"] = series.map((AnalyticsPoint e) => e.toJson()).toList();
    return json;
  }
}

class PatientDemographics {
  const PatientDemographics({
    required this.patientId,
    required this.name,
    this.age,
    this.gender,
    this.phone,
    this.occupation,
    required this.allergies,
  });

  factory PatientDemographics.fromJson(Map<String, dynamic> json) => PatientDemographics(
        patientId: json["patientId"] as String,
        name: json["name"] as String,
        age: json["age"] == null ? null : (json["age"] as num).toInt(),
        gender: json["gender"] == null ? null : Gender.fromWire(json["gender"] as String),
        phone: json["phone"] == null ? null : json["phone"] as String,
        occupation: json["occupation"] == null ? null : json["occupation"] as String,
        allergies: (json["allergies"] as List<dynamic>).map((dynamic e) => e as String).toList(),
      );

  final ObjectId patientId;
  final String name;
  final int? age;
  final Gender? gender;
  /// Present only for the treating practitioner on a live or completed
  /// consultation. Absent from the patient list, where it would be a directory.
  final String? phone;
  final String? occupation;
  final List<String> allergies;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["patientId"] = patientId;
    json["name"] = name;
    if (age != null) json["age"] = age!;
    if (gender != null) json["gender"] = gender!.wire;
    if (phone != null) json["phone"] = phone!;
    if (occupation != null) json["occupation"] = occupation!;
    json["allergies"] = allergies.map((String e) => e).toList();
    return json;
  }
}

class PatientHistoryDiagnosis {
  const PatientHistoryDiagnosis({
    required this.name,
    this.code,
  });

  factory PatientHistoryDiagnosis.fromJson(Map<String, dynamic> json) => PatientHistoryDiagnosis(
        name: json["name"] as String,
        code: json["code"] == null ? null : json["code"] as String,
      );

  final String name;
  final String? code;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["name"] = name;
    if (code != null) json["code"] = code!;
    return json;
  }
}

class PatientHistoryConsultation {
  const PatientHistoryConsultation({
    required this.id,
    required this.at,
    required this.status,
    required this.type,
    required this.doctorName,
    required this.mine,
    this.chiefComplaint,
    this.findings,
    this.prakriti,
    this.notes,
    required this.diagnoses,
  });

  factory PatientHistoryConsultation.fromJson(Map<String, dynamic> json) => PatientHistoryConsultation(
        id: json["id"] as String,
        at: json["at"] as String,
        status: ConsultationStatus.fromWire(json["status"] as String),
        type: ConsultationType.fromWire(json["type"] as String),
        doctorName: json["doctorName"] as String,
        mine: json["mine"] as bool,
        chiefComplaint: json["chiefComplaint"] == null ? null : json["chiefComplaint"] as String,
        findings: json["findings"] == null ? null : json["findings"] as String,
        prakriti: json["prakriti"] == null ? null : json["prakriti"] as String,
        notes: json["notes"] == null ? null : json["notes"] as String,
        diagnoses: (json["diagnoses"] as List<dynamic>).map((dynamic e) => PatientHistoryDiagnosis.fromJson(e as Map<String, dynamic>)).toList(),
      );

  final ObjectId id;
  final String at;
  final ConsultationStatus status;
  final ConsultationType type;
  final String doctorName;
  /// Whether this consultation was the viewing practitioner's own. Attribution
  /// matters clinically — a Vaidya reading a colleague's diagnosis may want to
  /// ring them about it — and it is what makes cross-doctor history defensible
  /// rather than anonymous.
  final bool mine;
  final String? chiefComplaint;
  final String? findings;
  final String? prakriti;
  final String? notes;
  final List<PatientHistoryDiagnosis> diagnoses;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["id"] = id;
    json["at"] = at;
    json["status"] = status.wire;
    json["type"] = type.wire;
    json["doctorName"] = doctorName;
    json["mine"] = mine;
    if (chiefComplaint != null) json["chiefComplaint"] = chiefComplaint!;
    if (findings != null) json["findings"] = findings!;
    if (prakriti != null) json["prakriti"] = prakriti!;
    if (notes != null) json["notes"] = notes!;
    json["diagnoses"] = diagnoses.map((PatientHistoryDiagnosis e) => e.toJson()).toList();
    return json;
  }
}

class PatientHistoryPrescription {
  const PatientHistoryPrescription({
    required this.id,
    required this.at,
    required this.doctorName,
    required this.mine,
    this.consultationId,
    this.superseded,
    this.advice,
    required this.medicines,
  });

  factory PatientHistoryPrescription.fromJson(Map<String, dynamic> json) => PatientHistoryPrescription(
        id: json["id"] as String,
        at: json["at"] as String,
        doctorName: json["doctorName"] as String,
        mine: json["mine"] as bool,
        consultationId: json["consultationId"] == null ? null : json["consultationId"] as String,
        superseded: json["superseded"] == null ? null : json["superseded"] as bool,
        advice: json["advice"] == null ? null : json["advice"] as String,
        medicines: (json["medicines"] as List<dynamic>).map((dynamic e) => PrescriptionMedicine.fromJson(e as Map<String, dynamic>)).toList(),
      );

  final ObjectId id;
  final String at;
  final String doctorName;
  final bool mine;
  final ObjectId? consultationId;
  final bool? superseded;
  final String? advice;
  final List<PrescriptionMedicine> medicines;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["id"] = id;
    json["at"] = at;
    json["doctorName"] = doctorName;
    json["mine"] = mine;
    if (consultationId != null) json["consultationId"] = consultationId!;
    if (superseded != null) json["superseded"] = superseded!;
    if (advice != null) json["advice"] = advice!;
    json["medicines"] = medicines.map((PrescriptionMedicine e) => e.toJson()).toList();
    return json;
  }
}

class PatientContextTotals {
  const PatientContextTotals({
    required this.consultations,
    required this.withMe,
    required this.prescriptions,
    this.firstSeenAt,
    this.lastSeenAt,
  });

  factory PatientContextTotals.fromJson(Map<String, dynamic> json) => PatientContextTotals(
        consultations: (json["consultations"] as num).toInt(),
        withMe: (json["withMe"] as num).toInt(),
        prescriptions: (json["prescriptions"] as num).toInt(),
        firstSeenAt: json["firstSeenAt"] == null ? null : json["firstSeenAt"] as String,
        lastSeenAt: json["lastSeenAt"] == null ? null : json["lastSeenAt"] as String,
      );

  final int consultations;
  final int withMe;
  final int prescriptions;
  final String? firstSeenAt;
  final String? lastSeenAt;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["consultations"] = consultations;
    json["withMe"] = withMe;
    json["prescriptions"] = prescriptions;
    if (firstSeenAt != null) json["firstSeenAt"] = firstSeenAt!;
    if (lastSeenAt != null) json["lastSeenAt"] = lastSeenAt!;
    return json;
  }
}

class PatientContext {
  const PatientContext({
    required this.patient,
    required this.consultations,
    required this.prescriptions,
    required this.reports,
    required this.totals,
  });

  factory PatientContext.fromJson(Map<String, dynamic> json) => PatientContext(
        patient: PatientDemographics.fromJson(json["patient"] as Map<String, dynamic>),
        consultations: (json["consultations"] as List<dynamic>).map((dynamic e) => PatientHistoryConsultation.fromJson(e as Map<String, dynamic>)).toList(),
        prescriptions: (json["prescriptions"] as List<dynamic>).map((dynamic e) => PatientHistoryPrescription.fromJson(e as Map<String, dynamic>)).toList(),
        reports: (json["reports"] as List<dynamic>).map((dynamic e) => MedicalReport.fromJson(e as Map<String, dynamic>)).toList(),
        totals: PatientContextTotals.fromJson(json["totals"] as Map<String, dynamic>),
      );

  final PatientDemographics patient;
  final List<PatientHistoryConsultation> consultations;
  final List<PatientHistoryPrescription> prescriptions;
  final List<MedicalReport> reports;
  final PatientContextTotals totals;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["patient"] = patient.toJson();
    json["consultations"] = consultations.map((PatientHistoryConsultation e) => e.toJson()).toList();
    json["prescriptions"] = prescriptions.map((PatientHistoryPrescription e) => e.toJson()).toList();
    json["reports"] = reports.map((MedicalReport e) => e.toJson()).toList();
    json["totals"] = totals.toJson();
    return json;
  }
}

class DoctorPatientSummary {
  const DoctorPatientSummary({
    required this.patientId,
    required this.name,
    this.age,
    this.gender,
    required this.consultations,
    required this.lastConsultationAt,
    this.lastConsultationId,
    this.lastDiagnosis,
    this.prescriptions,
  });

  factory DoctorPatientSummary.fromJson(Map<String, dynamic> json) => DoctorPatientSummary(
        patientId: json["patientId"] as String,
        name: json["name"] as String,
        age: json["age"] == null ? null : (json["age"] as num).toInt(),
        gender: json["gender"] == null ? null : Gender.fromWire(json["gender"] as String),
        consultations: (json["consultations"] as num).toInt(),
        lastConsultationAt: json["lastConsultationAt"] as String,
        lastConsultationId: json["lastConsultationId"] == null ? null : json["lastConsultationId"] as String,
        lastDiagnosis: json["lastDiagnosis"] == null ? null : json["lastDiagnosis"] as String,
        prescriptions: json["prescriptions"] == null ? null : (json["prescriptions"] as num).toInt(),
      );

  final ObjectId patientId;
  final String name;
  final int? age;
  final Gender? gender;
  final int consultations;
  final String lastConsultationAt;
  final ObjectId? lastConsultationId;
  final String? lastDiagnosis;
  final int? prescriptions;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["patientId"] = patientId;
    json["name"] = name;
    if (age != null) json["age"] = age!;
    if (gender != null) json["gender"] = gender!.wire;
    json["consultations"] = consultations;
    json["lastConsultationAt"] = lastConsultationAt;
    if (lastConsultationId != null) json["lastConsultationId"] = lastConsultationId!;
    if (lastDiagnosis != null) json["lastDiagnosis"] = lastDiagnosis!;
    if (prescriptions != null) json["prescriptions"] = prescriptions!;
    return json;
  }
}

class DoctorPatientList {
  const DoctorPatientList({
    required this.data,
    required this.meta,
  });

  factory DoctorPatientList.fromJson(Map<String, dynamic> json) => DoctorPatientList(
        data: (json["data"] as List<dynamic>).map((dynamic e) => DoctorPatientSummary.fromJson(e as Map<String, dynamic>)).toList(),
        meta: PaginationMeta.fromJson(json["meta"] as Map<String, dynamic>),
      );

  final List<DoctorPatientSummary> data;
  final PaginationMeta meta;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["data"] = data.map((DoctorPatientSummary e) => e.toJson()).toList();
    json["meta"] = meta.toJson();
    return json;
  }
}

/// One prescribed medicine, priced live against today's catalogue. A medicine we do
/// not stock is returned with `available: false` rather than omitted — the patient
/// needs to see the whole prescription, and silently dropping a line would make the
/// buy screen disagree with the document their Vaidya wrote.
class PurchasableMedicine {
  const PurchasableMedicine({
    required this.name,
    this.productId,
    this.slug,
    this.image,
    this.dosage,
    this.timing,
    this.durationDays,
    required this.quantity,
    this.unitPrice,
    this.mrp,
    this.lineTotal,
    this.stock,
    required this.inStock,
    required this.available,
    required this.requiresPrescription,
  });

  factory PurchasableMedicine.fromJson(Map<String, dynamic> json) => PurchasableMedicine(
        name: json["name"] as String,
        productId: json["productId"] == null ? null : json["productId"] as String,
        slug: json["slug"] == null ? null : json["slug"] as String,
        image: json["image"] == null ? null : json["image"] as String,
        dosage: json["dosage"] == null ? null : json["dosage"] as String,
        timing: json["timing"] == null ? null : json["timing"] as String,
        durationDays: json["durationDays"] == null ? null : (json["durationDays"] as num).toInt(),
        quantity: (json["quantity"] as num).toInt(),
        unitPrice: json["unitPrice"] == null ? null : (json["unitPrice"] as num).toInt(),
        mrp: json["mrp"] == null ? null : (json["mrp"] as num).toInt(),
        lineTotal: json["lineTotal"] == null ? null : (json["lineTotal"] as num).toInt(),
        stock: json["stock"] == null ? null : (json["stock"] as num).toInt(),
        inStock: json["inStock"] as bool,
        available: json["available"] as bool,
        requiresPrescription: json["requiresPrescription"] as bool,
      );

  final String name;
  final ObjectId? productId;
  final String? slug;
  final String? image;
  final String? dosage;
  final String? timing;
  final int? durationDays;
  final int quantity;
  final Paise? unitPrice;
  final Paise? mrp;
  final Paise? lineTotal;
  final int? stock;
  final bool inStock;
  /// Whether we sell it at all. False for a medicine outside our catalogue.
  final bool available;
  final bool requiresPrescription;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["name"] = name;
    if (productId != null) json["productId"] = productId!;
    if (slug != null) json["slug"] = slug!;
    if (image != null) json["image"] = image!;
    if (dosage != null) json["dosage"] = dosage!;
    if (timing != null) json["timing"] = timing!;
    if (durationDays != null) json["durationDays"] = durationDays!;
    json["quantity"] = quantity;
    if (unitPrice != null) json["unitPrice"] = unitPrice!;
    if (mrp != null) json["mrp"] = mrp!;
    if (lineTotal != null) json["lineTotal"] = lineTotal!;
    if (stock != null) json["stock"] = stock!;
    json["inStock"] = inStock;
    json["available"] = available;
    json["requiresPrescription"] = requiresPrescription;
    return json;
  }
}

class PurchasablePrescription {
  const PurchasablePrescription({
    required this.prescriptionId,
    this.superseded,
    required this.items,
    required this.purchasableTotal,
    required this.anyPurchasable,
  });

  factory PurchasablePrescription.fromJson(Map<String, dynamic> json) => PurchasablePrescription(
        prescriptionId: json["prescriptionId"] as String,
        superseded: json["superseded"] == null ? null : json["superseded"] as bool,
        items: (json["items"] as List<dynamic>).map((dynamic e) => PurchasableMedicine.fromJson(e as Map<String, dynamic>)).toList(),
        purchasableTotal: (json["purchasableTotal"] as num).toInt(),
        anyPurchasable: json["anyPurchasable"] as bool,
      );

  final ObjectId prescriptionId;
  /// A later correction replaced this prescription. Dispensing against a
  /// superseded one is dispensing the wrong dose, so the buy actions are refused.
  final bool? superseded;
  final List<PurchasableMedicine> items;
  final Paise purchasableTotal;
  final bool anyPurchasable;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["prescriptionId"] = prescriptionId;
    if (superseded != null) json["superseded"] = superseded!;
    json["items"] = items.map((PurchasableMedicine e) => e.toJson()).toList();
    json["purchasableTotal"] = purchasableTotal;
    json["anyPurchasable"] = anyPurchasable;
    return json;
  }
}

enum FranchiseStatus {
  active("active"),
  inactive("inactive");

  const FranchiseStatus(this.wire);

  /// The value that travels on the wire. Never switch on `name`.
  final String wire;

  static FranchiseStatus fromWire(String value) {
    for (final FranchiseStatus member in values) {
      if (member.wire == value) return member;
    }
    throw ArgumentError.value(value, 'value', 'Unknown FranchiseStatus');
  }
}

/// An admin-managed directory record. Franchises do **not** own doctors, hold
/// revenue, fulfil orders, or have logins in this phase — deliberately, so the
/// hierarchy can be established before any business logic is hung off it.
class Franchise {
  const Franchise({
    required this.id,
    required this.name,
    this.code,
    required this.state,
    required this.district,
    this.addressLine1,
    this.addressLine2,
    this.city,
    this.pincode,
    this.contactPerson,
    this.contactPhone,
    this.contactEmail,
    this.registrationNumber,
    this.notes,
    required this.status,
    required this.createdAt,
  });

  factory Franchise.fromJson(Map<String, dynamic> json) => Franchise(
        id: json["id"] as String,
        name: json["name"] as String,
        code: json["code"] == null ? null : json["code"] as String,
        state: json["state"] as String,
        district: json["district"] as String,
        addressLine1: json["addressLine1"] == null ? null : json["addressLine1"] as String,
        addressLine2: json["addressLine2"] == null ? null : json["addressLine2"] as String,
        city: json["city"] == null ? null : json["city"] as String,
        pincode: json["pincode"] == null ? null : json["pincode"] as String,
        contactPerson: json["contactPerson"] == null ? null : json["contactPerson"] as String,
        contactPhone: json["contactPhone"] == null ? null : json["contactPhone"] as String,
        contactEmail: json["contactEmail"] == null ? null : json["contactEmail"] as String,
        registrationNumber: json["registrationNumber"] == null ? null : json["registrationNumber"] as String,
        notes: json["notes"] == null ? null : json["notes"] as String,
        status: FranchiseStatus.fromWire(json["status"] as String),
        createdAt: json["createdAt"] as String,
      );

  final ObjectId id;
  final String name;
  final String? code;
  final String state;
  final String district;
  final String? addressLine1;
  final String? addressLine2;
  final String? city;
  final String? pincode;
  final String? contactPerson;
  final String? contactPhone;
  final String? contactEmail;
  final String? registrationNumber;
  final String? notes;
  final FranchiseStatus status;
  final String createdAt;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["id"] = id;
    json["name"] = name;
    if (code != null) json["code"] = code!;
    json["state"] = state;
    json["district"] = district;
    if (addressLine1 != null) json["addressLine1"] = addressLine1!;
    if (addressLine2 != null) json["addressLine2"] = addressLine2!;
    if (city != null) json["city"] = city!;
    if (pincode != null) json["pincode"] = pincode!;
    if (contactPerson != null) json["contactPerson"] = contactPerson!;
    if (contactPhone != null) json["contactPhone"] = contactPhone!;
    if (contactEmail != null) json["contactEmail"] = contactEmail!;
    if (registrationNumber != null) json["registrationNumber"] = registrationNumber!;
    if (notes != null) json["notes"] = notes!;
    json["status"] = status.wire;
    json["createdAt"] = createdAt;
    return json;
  }
}

class FranchiseList {
  const FranchiseList({
    required this.data,
    required this.meta,
  });

  factory FranchiseList.fromJson(Map<String, dynamic> json) => FranchiseList(
        data: (json["data"] as List<dynamic>).map((dynamic e) => Franchise.fromJson(e as Map<String, dynamic>)).toList(),
        meta: PaginationMeta.fromJson(json["meta"] as Map<String, dynamic>),
      );

  final List<Franchise> data;
  final PaginationMeta meta;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["data"] = data.map((Franchise e) => e.toJson()).toList();
    json["meta"] = meta.toJson();
    return json;
  }
}

class FranchiseInput {
  const FranchiseInput({
    required this.name,
    this.code,
    required this.state,
    required this.district,
    this.addressLine1,
    this.addressLine2,
    this.city,
    this.pincode,
    this.contactPerson,
    this.contactPhone,
    this.contactEmail,
    this.registrationNumber,
    this.notes,
    this.status,
  });

  factory FranchiseInput.fromJson(Map<String, dynamic> json) => FranchiseInput(
        name: json["name"] as String,
        code: json["code"] == null ? null : json["code"] as String,
        state: json["state"] as String,
        district: json["district"] as String,
        addressLine1: json["addressLine1"] == null ? null : json["addressLine1"] as String,
        addressLine2: json["addressLine2"] == null ? null : json["addressLine2"] as String,
        city: json["city"] == null ? null : json["city"] as String,
        pincode: json["pincode"] == null ? null : json["pincode"] as String,
        contactPerson: json["contactPerson"] == null ? null : json["contactPerson"] as String,
        contactPhone: json["contactPhone"] == null ? null : json["contactPhone"] as String,
        contactEmail: json["contactEmail"] == null ? null : json["contactEmail"] as String,
        registrationNumber: json["registrationNumber"] == null ? null : json["registrationNumber"] as String,
        notes: json["notes"] == null ? null : json["notes"] as String,
        status: json["status"] == null ? null : FranchiseStatus.fromWire(json["status"] as String),
      );

  final String name;
  final String? code;
  final String state;
  final String district;
  final String? addressLine1;
  final String? addressLine2;
  final String? city;
  final String? pincode;
  final String? contactPerson;
  final String? contactPhone;
  final String? contactEmail;
  final String? registrationNumber;
  final String? notes;
  final FranchiseStatus? status;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["name"] = name;
    if (code != null) json["code"] = code!;
    json["state"] = state;
    json["district"] = district;
    if (addressLine1 != null) json["addressLine1"] = addressLine1!;
    if (addressLine2 != null) json["addressLine2"] = addressLine2!;
    if (city != null) json["city"] = city!;
    if (pincode != null) json["pincode"] = pincode!;
    if (contactPerson != null) json["contactPerson"] = contactPerson!;
    if (contactPhone != null) json["contactPhone"] = contactPhone!;
    if (contactEmail != null) json["contactEmail"] = contactEmail!;
    if (registrationNumber != null) json["registrationNumber"] = registrationNumber!;
    if (notes != null) json["notes"] = notes!;
    if (status != null) json["status"] = status!.wire;
    return json;
  }
}

/// The values actually present, so a filter cannot promise an empty page.
class FranchiseFacets {
  const FranchiseFacets({
    required this.states,
    required this.districts,
  });

  factory FranchiseFacets.fromJson(Map<String, dynamic> json) => FranchiseFacets(
        states: (json["states"] as List<dynamic>).map((dynamic e) => e as String).toList(),
        districts: (json["districts"] as List<dynamic>).map((dynamic e) => e as String).toList(),
      );

  final List<String> states;
  final List<String> districts;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["states"] = states.map((String e) => e).toList();
    json["districts"] = districts.map((String e) => e).toList();
    return json;
  }
}

class LandingBanner {
  const LandingBanner({
    required this.id,
    required this.title,
    this.subtitle,
    this.description,
    this.imageUrl,
    this.imageObjectKey,
    this.imageAlt,
    this.ctaLabel,
    this.ctaHref,
    required this.startsAt,
    this.endsAt,
    required this.isActive,
    required this.priority,
    this.live,
    required this.createdAt,
  });

  factory LandingBanner.fromJson(Map<String, dynamic> json) => LandingBanner(
        id: json["id"] as String,
        title: json["title"] as String,
        subtitle: json["subtitle"] == null ? null : json["subtitle"] as String,
        description: json["description"] == null ? null : json["description"] as String,
        imageUrl: json["imageUrl"] == null ? null : json["imageUrl"] as String,
        imageObjectKey: json["imageObjectKey"] == null ? null : json["imageObjectKey"] as String,
        imageAlt: json["imageAlt"] == null ? null : json["imageAlt"] as String,
        ctaLabel: json["ctaLabel"] == null ? null : json["ctaLabel"] as String,
        ctaHref: json["ctaHref"] == null ? null : json["ctaHref"] as String,
        startsAt: json["startsAt"] as String,
        endsAt: json["endsAt"] == null ? null : json["endsAt"] as String,
        isActive: json["isActive"] as bool,
        priority: (json["priority"] as num).toInt(),
        live: json["live"] == null ? null : json["live"] as bool,
        createdAt: json["createdAt"] as String,
      );

  final ObjectId id;
  final String title;
  final String? subtitle;
  final String? description;
  /// Signed read URL, minted per request. The stored value is a key.
  final String? imageUrl;
  final String? imageObjectKey;
  final String? imageAlt;
  final String? ctaLabel;
  final String? ctaHref;
  final String startsAt;
  final String? endsAt;
  final bool isActive;
  final int priority;
  /// Whether it is on the site *right now* — active, started, and not expired.
  /// Computed, never stored: a cached "is live" flag would need a sweeper and
  /// would be wrong between sweeps, which for a sale banner means showing an
  /// expired offer.
  final bool? live;
  final String createdAt;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["id"] = id;
    json["title"] = title;
    if (subtitle != null) json["subtitle"] = subtitle!;
    if (description != null) json["description"] = description!;
    if (imageUrl != null) json["imageUrl"] = imageUrl!;
    if (imageObjectKey != null) json["imageObjectKey"] = imageObjectKey!;
    if (imageAlt != null) json["imageAlt"] = imageAlt!;
    if (ctaLabel != null) json["ctaLabel"] = ctaLabel!;
    if (ctaHref != null) json["ctaHref"] = ctaHref!;
    json["startsAt"] = startsAt;
    if (endsAt != null) json["endsAt"] = endsAt!;
    json["isActive"] = isActive;
    json["priority"] = priority;
    if (live != null) json["live"] = live!;
    json["createdAt"] = createdAt;
    return json;
  }
}

class LandingBannerList {
  const LandingBannerList({
    required this.data,
    required this.meta,
  });

  factory LandingBannerList.fromJson(Map<String, dynamic> json) => LandingBannerList(
        data: (json["data"] as List<dynamic>).map((dynamic e) => LandingBanner.fromJson(e as Map<String, dynamic>)).toList(),
        meta: PaginationMeta.fromJson(json["meta"] as Map<String, dynamic>),
      );

  final List<LandingBanner> data;
  final PaginationMeta meta;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["data"] = data.map((LandingBanner e) => e.toJson()).toList();
    json["meta"] = meta.toJson();
    return json;
  }
}

class LandingBannerInput {
  const LandingBannerInput({
    required this.title,
    this.subtitle,
    this.description,
    this.imageObjectKey,
    this.imageAlt,
    this.ctaLabel,
    this.ctaHref,
    required this.startsAt,
    this.endsAt,
    this.isActive,
    this.priority,
  });

  factory LandingBannerInput.fromJson(Map<String, dynamic> json) => LandingBannerInput(
        title: json["title"] as String,
        subtitle: json["subtitle"] == null ? null : json["subtitle"] as String,
        description: json["description"] == null ? null : json["description"] as String,
        imageObjectKey: json["imageObjectKey"] == null ? null : json["imageObjectKey"] as String,
        imageAlt: json["imageAlt"] == null ? null : json["imageAlt"] as String,
        ctaLabel: json["ctaLabel"] == null ? null : json["ctaLabel"] as String,
        ctaHref: json["ctaHref"] == null ? null : json["ctaHref"] as String,
        startsAt: json["startsAt"] as String,
        endsAt: json["endsAt"] == null ? null : json["endsAt"] as String,
        isActive: json["isActive"] == null ? null : json["isActive"] as bool,
        priority: json["priority"] == null ? null : (json["priority"] as num).toInt(),
      );

  final String title;
  final String? subtitle;
  final String? description;
  final String? imageObjectKey;
  final String? imageAlt;
  final String? ctaLabel;
  final String? ctaHref;
  final String startsAt;
  final String? endsAt;
  final bool? isActive;
  final int? priority;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["title"] = title;
    if (subtitle != null) json["subtitle"] = subtitle!;
    if (description != null) json["description"] = description!;
    if (imageObjectKey != null) json["imageObjectKey"] = imageObjectKey!;
    if (imageAlt != null) json["imageAlt"] = imageAlt!;
    if (ctaLabel != null) json["ctaLabel"] = ctaLabel!;
    if (ctaHref != null) json["ctaHref"] = ctaHref!;
    json["startsAt"] = startsAt;
    if (endsAt != null) json["endsAt"] = endsAt!;
    if (isActive != null) json["isActive"] = isActive!;
    if (priority != null) json["priority"] = priority!;
    return json;
  }
}

/// A closed set. The landing page has these six configurable surfaces and adding a
/// seventh is a code change — an open-ended key would let an admin create a section
/// nothing renders, which looks like a broken save.
enum LandingSectionKey {
  hero("hero"),
  about("about"),
  essentialConsult("essential_consult"),
  essentialPrescription("essential_prescription"),
  essentialMedicines("essential_medicines"),
  closing("closing");

  const LandingSectionKey(this.wire);

  /// The value that travels on the wire. Never switch on `name`.
  final String wire;

  static LandingSectionKey fromWire(String value) {
    for (final LandingSectionKey member in values) {
      if (member.wire == value) return member;
    }
    throw ArgumentError.value(value, 'value', 'Unknown LandingSectionKey');
  }
}

/// An **override layer**. Every field is nullable and null means "use the built-in
/// copy from the message files" — so the CMS changes what somebody wants changed
/// and leaves translation a translation job rather than a data-entry one.
class LandingSection {
  const LandingSection({
    required this.key,
    this.mediaUrl,
    this.mediaObjectKey,
    this.mediaAlt,
    this.headline,
    this.subheadline,
    this.ctaLabel,
    this.ctaHref,
    this.updatedAt,
  });

  factory LandingSection.fromJson(Map<String, dynamic> json) => LandingSection(
        key: LandingSectionKey.fromWire(json["key"] as String),
        mediaUrl: json["mediaUrl"] == null ? null : json["mediaUrl"] as String,
        mediaObjectKey: json["mediaObjectKey"] == null ? null : json["mediaObjectKey"] as String,
        mediaAlt: json["mediaAlt"] == null ? null : json["mediaAlt"] as String,
        headline: json["headline"] == null ? null : json["headline"] as String,
        subheadline: json["subheadline"] == null ? null : json["subheadline"] as String,
        ctaLabel: json["ctaLabel"] == null ? null : json["ctaLabel"] as String,
        ctaHref: json["ctaHref"] == null ? null : json["ctaHref"] as String,
        updatedAt: json["updatedAt"] == null ? null : json["updatedAt"] as String,
      );

  final LandingSectionKey key;
  final String? mediaUrl;
  final String? mediaObjectKey;
  final String? mediaAlt;
  final String? headline;
  final String? subheadline;
  final String? ctaLabel;
  final String? ctaHref;
  final String? updatedAt;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["key"] = key.wire;
    if (mediaUrl != null) json["mediaUrl"] = mediaUrl!;
    if (mediaObjectKey != null) json["mediaObjectKey"] = mediaObjectKey!;
    if (mediaAlt != null) json["mediaAlt"] = mediaAlt!;
    if (headline != null) json["headline"] = headline!;
    if (subheadline != null) json["subheadline"] = subheadline!;
    if (ctaLabel != null) json["ctaLabel"] = ctaLabel!;
    if (ctaHref != null) json["ctaHref"] = ctaHref!;
    if (updatedAt != null) json["updatedAt"] = updatedAt!;
    return json;
  }
}

class LandingSectionList {
  const LandingSectionList({
    required this.data,
  });

  factory LandingSectionList.fromJson(Map<String, dynamic> json) => LandingSectionList(
        data: (json["data"] as List<dynamic>).map((dynamic e) => LandingSection.fromJson(e as Map<String, dynamic>)).toList(),
      );

  final List<LandingSection> data;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["data"] = data.map((LandingSection e) => e.toJson()).toList();
    return json;
  }
}

class LandingSectionInput {
  const LandingSectionInput({
    this.mediaObjectKey,
    this.mediaAlt,
    this.headline,
    this.subheadline,
    this.ctaLabel,
    this.ctaHref,
  });

  factory LandingSectionInput.fromJson(Map<String, dynamic> json) => LandingSectionInput(
        mediaObjectKey: json["mediaObjectKey"] == null ? null : json["mediaObjectKey"] as String,
        mediaAlt: json["mediaAlt"] == null ? null : json["mediaAlt"] as String,
        headline: json["headline"] == null ? null : json["headline"] as String,
        subheadline: json["subheadline"] == null ? null : json["subheadline"] as String,
        ctaLabel: json["ctaLabel"] == null ? null : json["ctaLabel"] as String,
        ctaHref: json["ctaHref"] == null ? null : json["ctaHref"] as String,
      );

  final String? mediaObjectKey;
  final String? mediaAlt;
  final String? headline;
  final String? subheadline;
  final String? ctaLabel;
  final String? ctaHref;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    if (mediaObjectKey != null) json["mediaObjectKey"] = mediaObjectKey!;
    if (mediaAlt != null) json["mediaAlt"] = mediaAlt!;
    if (headline != null) json["headline"] = headline!;
    if (subheadline != null) json["subheadline"] = subheadline!;
    if (ctaLabel != null) json["ctaLabel"] = ctaLabel!;
    if (ctaHref != null) json["ctaHref"] = ctaHref!;
    return json;
  }
}

/// Both halves in one cacheable call. The landing page is the most-hit page on the
/// site and two round trips for content that changes twice a month would be waste.
class LandingContent {
  const LandingContent({
    required this.sections,
    required this.banners,
  });

  factory LandingContent.fromJson(Map<String, dynamic> json) => LandingContent(
        sections: (json["sections"] as List<dynamic>).map((dynamic e) => LandingSection.fromJson(e as Map<String, dynamic>)).toList(),
        banners: (json["banners"] as List<dynamic>).map((dynamic e) => LandingBanner.fromJson(e as Map<String, dynamic>)).toList(),
      );

  final List<LandingSection> sections;
  final List<LandingBanner> banners;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["sections"] = sections.map((LandingSection e) => e.toJson()).toList();
    json["banners"] = banners.map((LandingBanner e) => e.toJson()).toList();
    return json;
  }
}

class PresenceHeartbeatEvent {
  const PresenceHeartbeatEvent({
    this.at,
  });

  factory PresenceHeartbeatEvent.fromJson(Map<String, dynamic> json) => PresenceHeartbeatEvent(
        at: json["at"] == null ? null : json["at"] as String,
      );

  final String? at;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    if (at != null) json["at"] = at!;
    return json;
  }
}

class ConsultationWatchEvent {
  const ConsultationWatchEvent({
    required this.consultationId,
  });

  factory ConsultationWatchEvent.fromJson(Map<String, dynamic> json) => ConsultationWatchEvent(
        consultationId: json["consultationId"] as String,
      );

  final ObjectId consultationId;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["consultationId"] = consultationId;
    return json;
  }
}

class ConsultationIdEvent {
  const ConsultationIdEvent({
    required this.consultationId,
  });

  factory ConsultationIdEvent.fromJson(Map<String, dynamic> json) => ConsultationIdEvent(
        consultationId: json["consultationId"] as String,
      );

  final ObjectId consultationId;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["consultationId"] = consultationId;
    return json;
  }
}

class ConsultationRingEvent {
  const ConsultationRingEvent({
    required this.consultationId,
    required this.patientName,
    this.symptoms,
    required this.fee,
    required this.expiresAt,
  });

  factory ConsultationRingEvent.fromJson(Map<String, dynamic> json) => ConsultationRingEvent(
        consultationId: json["consultationId"] as String,
        patientName: json["patientName"] as String,
        symptoms: json["symptoms"] == null ? null : json["symptoms"] as String,
        fee: (json["fee"] as num).toInt(),
        expiresAt: json["expiresAt"] as String,
      );

  final ObjectId consultationId;
  final String patientName;
  final String? symptoms;
  final Paise fee;
  final String expiresAt;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["consultationId"] = consultationId;
    json["patientName"] = patientName;
    if (symptoms != null) json["symptoms"] = symptoms!;
    json["fee"] = fee;
    json["expiresAt"] = expiresAt;
    return json;
  }
}

class ConsultationAcceptedEvent {
  const ConsultationAcceptedEvent({
    required this.consultationId,
    required this.roomId,
  });

  factory ConsultationAcceptedEvent.fromJson(Map<String, dynamic> json) => ConsultationAcceptedEvent(
        consultationId: json["consultationId"] as String,
        roomId: json["roomId"] as String,
      );

  final ObjectId consultationId;
  final String roomId;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["consultationId"] = consultationId;
    json["roomId"] = roomId;
    return json;
  }
}

class ConsultationRejectedEvent {
  const ConsultationRejectedEvent({
    required this.consultationId,
    this.reason,
  });

  factory ConsultationRejectedEvent.fromJson(Map<String, dynamic> json) => ConsultationRejectedEvent(
        consultationId: json["consultationId"] as String,
        reason: json["reason"] == null ? null : json["reason"] as String,
      );

  final ObjectId consultationId;
  final String? reason;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["consultationId"] = consultationId;
    if (reason != null) json["reason"] = reason!;
    return json;
  }
}

class ConsultationCancelledEvent {
  const ConsultationCancelledEvent({
    required this.consultationId,
    required this.by,
  });

  factory ConsultationCancelledEvent.fromJson(Map<String, dynamic> json) => ConsultationCancelledEvent(
        consultationId: json["consultationId"] as String,
        by: CancelledBy.fromWire(json["by"] as String),
      );

  final ObjectId consultationId;
  final CancelledBy by;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["consultationId"] = consultationId;
    json["by"] = by.wire;
    return json;
  }
}

class ConsultationParticipantEvent {
  const ConsultationParticipantEvent({
    required this.consultationId,
    required this.role,
  });

  factory ConsultationParticipantEvent.fromJson(Map<String, dynamic> json) => ConsultationParticipantEvent(
        consultationId: json["consultationId"] as String,
        role: UserRole.fromWire(json["role"] as String),
      );

  final ObjectId consultationId;
  final UserRole role;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["consultationId"] = consultationId;
    json["role"] = role.wire;
    return json;
  }
}

class PresenceUpdateEvent {
  const PresenceUpdateEvent({
    required this.doctorId,
    required this.status,
  });

  factory PresenceUpdateEvent.fromJson(Map<String, dynamic> json) => PresenceUpdateEvent(
        doctorId: json["doctorId"] as String,
        status: PresenceStatus.fromWire(json["status"] as String),
      );

  final ObjectId doctorId;
  final PresenceStatus status;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["doctorId"] = doctorId;
    json["status"] = status.wire;
    return json;
  }
}

class OrderStatusEvent {
  const OrderStatusEvent({
    required this.orderId,
    required this.status,
  });

  factory OrderStatusEvent.fromJson(Map<String, dynamic> json) => OrderStatusEvent(
        orderId: json["orderId"] as String,
        status: OrderStatus.fromWire(json["status"] as String),
      );

  final ObjectId orderId;
  final OrderStatus status;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["orderId"] = orderId;
    json["status"] = status.wire;
    return json;
  }
}

class NotificationEvent {
  const NotificationEvent({
    required this.notification,
  });

  factory NotificationEvent.fromJson(Map<String, dynamic> json) => NotificationEvent(
        notification: Notification.fromJson(json["notification"] as Map<String, dynamic>),
      );

  final Notification notification;

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> json = <String, dynamic>{};
    json["notification"] = notification.toJson();
    return json;
  }
}

/// Socket.io namespace. The handshake carries the same JWT as REST.
const String kSocketNamespace = "/rt";

/// Client -> server event names.
/// None of these mutate state — that is a REST call (CLAUDE.md rule 3).
abstract final class ClientEvents {
  /// Doctor only, every HEARTBEAT_INTERVAL_MS.
  static const String pRESENCEHEARTBEAT = "presence:heartbeat";
  /// Joins the consultation room. The server validates the caller is a party.
  static const String cONSULTATIONWATCH = "consultation:watch";
  /// Leaves the consultation room.
  static const String cONSULTATIONUNWATCH = "consultation:unwatch";
}

/// Server -> client event names.
/// Each has a REST equivalent, so a client that missed one recovers by polling.
abstract final class ServerEvents {
  /// REST: GET /doctors/me/consultations/ringing
  static const String cONSULTATIONRING = "consultation:ring";
  /// REST: GET /consultations/{id}
  static const String cONSULTATIONACCEPTED = "consultation:accepted";
  /// REST: GET /consultations/{id}
  static const String cONSULTATIONREJECTED = "consultation:rejected";
  /// REST: GET /consultations/{id}
  static const String cONSULTATIONTIMEOUT = "consultation:timeout";
  /// REST: GET /consultations/{id}
  static const String cONSULTATIONCANCELLED = "consultation:cancelled";
  /// REST: GET /consultations/{id}
  static const String cONSULTATIONPARTICIPANTJOINED = "consultation:participant_joined";
  /// REST: GET /consultations/{id}
  static const String cONSULTATIONPARTICIPANTLEFT = "consultation:participant_left";
  /// REST: GET /consultations/{id}
  static const String cONSULTATIONCOMPLETED = "consultation:completed";
  /// REST: GET /public/doctors/{id}
  static const String pRESENCEUPDATE = "presence:update";
  /// REST: GET /orders/{id}
  static const String oRDERSTATUS = "order:status";
  /// REST: GET /me/notifications
  static const String nOTIFICATIONNEW = "notification:new";
}
