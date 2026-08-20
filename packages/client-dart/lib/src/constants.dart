// GENERATED FILE — DO NOT EDIT.
//
// Produced by `pnpm generate:clients` from packages/contracts/openapi.yaml.
// Edit the spec and regenerate. CI regenerates and fails if this file changes,
// which is what stops the Flutter app drifting from the web app (spec 6.2).

import 'dart:convert';

import 'package:crypto/crypto.dart';

/// How long a doctor has to accept before the timeout job fires (spec 6.1).
const int kConsultationTimeoutMs = 45000;

/// A doctor whose last heartbeat is older than this is treated as offline.
const int kPresenceGraceMs = 45000;

/// How often a connected doctor emits `presence:heartbeat`.
const int kHeartbeatIntervalMs = 15000;

/// Follow-up plan validity, counted from the source consultation's `endedAt`.
const int kFollowUpPlanDays = 15;

/// Free calls granted by a follow-up plan.
const int kFollowUpFreeCalls = 3;

/// Socket-loss fallback poll interval for the patient's waiting screen (spec 6.1).
const int kConsultationPollIntervalMs = 3000;

/// See [roomId].
const String kRoomIdPrefix = "room_cons_";

/// Agora rejects 0 — it means "assign me a UID" — so the usable range starts at 1.
const int kAgoraUidMin = 1;

/// Agora UIDs are a 32-bit unsigned value, but Dart and Java ints are signed.
const int kAgoraUidMax = 2147483647;

/// The Socket.io room and the Agora channel for a consultation.
///
/// One function, two names, because they are the same string by design — a call is
/// a room and a room is a channel. If they ever diverge, the two participants land
/// in different places and each sees an empty call.
String roomId(String consultationId) => '$kRoomIdPrefix$consultationId';

/// Identical to [roomId]. Kept as a separate name because call sites read better.
String agoraChannel(String consultationId) => roomId(consultationId);

/// Derives a stable Agora UID from a user id.
///
/// SHA-256 the id, take the first 4 bytes as a big-endian uint32, and map it into
/// Agora's usable range 1..2^31-1.
///
/// This must produce byte-identical results to the TypeScript `agoraUid` in
/// `packages/contracts/src/constants.ts`. Both are pinned by
/// `packages/contracts/shared/uid-vectors.json`, which both test suites read, so a
/// divergence fails CI rather than silently putting the patient and the Vaidya in
/// two different rooms.
int agoraUid(String userId) {
  final Digest digest = sha256.convert(utf8.encode(userId));
  final List<int> bytes = digest.bytes;

  final int unsigned =
      (bytes[0] << 24) | (bytes[1] << 16) | (bytes[2] << 8) | bytes[3];

  return (unsigned % kAgoraUidMax) + kAgoraUidMin;
}

/// Room names used by the server for targeted emits.
abstract final class SocketRooms {
  static String user(String userId) => 'user:$userId';
  static String doctor(String doctorId) => 'doctor:$doctorId';
  static String consultation(String consultationId) => 'consultation:$consultationId';
}
