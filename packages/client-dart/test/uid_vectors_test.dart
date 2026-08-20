// GENERATED FILE — DO NOT EDIT.
//
// Produced by `pnpm generate:clients` from packages/contracts/openapi.yaml.
// Edit the spec and regenerate. CI regenerates and fails if this file changes,
// which is what stops the Flutter app drifting from the web app (spec 6.2).

import 'dart:convert';
import 'dart:io';

import 'package:dheergayush_client/dheergayush_client.dart';
import 'package:test/test.dart';

/// The fixture is deliberately shared with the TypeScript suite rather than
/// duplicated. Both languages read the same 20 pairs, so a change to either
/// implementation of `agoraUid` fails CI in both.
File _vectorsFile() {
  for (final String path in <String>[
    '../contracts/shared/uid-vectors.json',
    'packages/contracts/shared/uid-vectors.json',
  ]) {
    final File file = File(path);
    if (file.existsSync()) return file;
  }
  throw StateError(
    'uid-vectors.json not found. Run from packages/client-dart or the repo root.',
  );
}

void main() {
  final Map<String, dynamic> fixture =
      jsonDecode(_vectorsFile().readAsStringSync()) as Map<String, dynamic>;
  final List<dynamic> vectors = fixture['vectors'] as List<dynamic>;

  group('agoraUid', () {
    test('matches every shared vector', () {
      expect(vectors, hasLength(20));

      for (final dynamic entry in vectors) {
        final Map<String, dynamic> vector = entry as Map<String, dynamic>;
        final String userId = vector['userId'] as String;

        expect(
          agoraUid(userId),
          equals(vector['uid'] as int),
          reason: 'agoraUid diverged from the shared fixture for "$userId". '
              'The patient and the Vaidya would land in different Agora rooms.',
        );
      }
    });

    test('always lands inside Agora\'s usable range', () {
      for (final dynamic entry in vectors) {
        final int uid = agoraUid((entry as Map<String, dynamic>)['userId'] as String);
        expect(uid, greaterThanOrEqualTo(kAgoraUidMin));
        expect(uid, lessThanOrEqualTo(kAgoraUidMax));
      }
    });

    test('is stable across calls', () {
      expect(agoraUid('stability-probe'), equals(agoraUid('stability-probe')));
    });
  });

  group('roomId', () {
    test('matches every shared vector', () {
      for (final dynamic entry in vectors) {
        final Map<String, dynamic> vector = entry as Map<String, dynamic>;
        expect(roomId(vector['userId'] as String), equals(vector['roomId'] as String));
      }
    });

    test('agoraChannel is the same string as roomId', () {
      expect(agoraChannel('507f1f77bcf86cd799439011'),
          equals(roomId('507f1f77bcf86cd799439011')));
    });
  });

  group('shared constants', () {
    test('match the values the spec declares', () {
      final Map<String, dynamic> constants =
          fixture['constants'] as Map<String, dynamic>;

      expect(kConsultationTimeoutMs, equals(constants['CONSULTATION_TIMEOUT_MS']));
      expect(kPresenceGraceMs, equals(constants['PRESENCE_GRACE_MS']));
      expect(kHeartbeatIntervalMs, equals(constants['HEARTBEAT_INTERVAL_MS']));
      expect(kFollowUpPlanDays, equals(constants['FOLLOW_UP_PLAN_DAYS']));
      expect(kAgoraUidMin, equals(constants['AGORA_UID_MIN']));
      expect(kAgoraUidMax, equals(constants['AGORA_UID_MAX']));
    });
  });
}
