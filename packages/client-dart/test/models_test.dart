// GENERATED FILE — DO NOT EDIT.
//
// Produced by `pnpm generate:clients` from packages/contracts/openapi.yaml.
// Edit the spec and regenerate. CI regenerates and fails if this file changes,
// which is what stops the Flutter app drifting from the web app (spec 6.2).

import 'package:dheergayush_client/dheergayush_client.dart';
import 'package:test/test.dart';

void main() {
  group('generated enums', () {
    test('ConsultationStatus round-trips every wire value', () {
      const List<String> wire = <String>[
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
      ];

      expect(ConsultationStatus.values.map((ConsultationStatus e) => e.wire).toList(),
          equals(wire));

      for (final String value in wire) {
        expect(ConsultationStatus.fromWire(value).wire, equals(value));
      }
    });

    test('an unknown wire value throws rather than defaulting', () {
      // A silently-defaulted status is how a cancelled call renders as ringing.
      expect(() => ConsultationStatus.fromWire('not_a_status'), throwsArgumentError);
    });
  });

  group('generated models', () {
    test('round-trip a consultation through JSON', () {
      final Map<String, dynamic> json = <String, dynamic>{
        'id': '507f1f77bcf86cd799439011',
        'patientId': '507f1f77bcf86cd799439012',
        'doctorId': '507f1f77bcf86cd799439013',
        'type': 'paid',
        'status': 'ringing',
        'roomId': 'room_cons_507f1f77bcf86cd799439011',
        'agoraChannel': 'room_cons_507f1f77bcf86cd799439011',
        'snapshot': <String, dynamic>{
          'doctorName': 'Dr Anjali Nair',
          'doctorRegNo': 'KAB-2019-4471',
          'fee': 49900,
        },
        'timestamps': <String, dynamic>{},
        'participants': <String, dynamic>{},
        'createdAt': '2026-08-06T09:30:00.000Z',
      };

      final Consultation consultation = Consultation.fromJson(json);

      expect(consultation.status, equals(ConsultationStatus.ringing));
      expect(consultation.snapshot.fee, equals(49900));
      expect(consultation.paymentId, isNull);

      // Money stays an int all the way through — no float ever touches the path.
      expect(consultation.snapshot.fee, isA<int>());

      expect(consultation.toJson()['status'], equals('ringing'));
      // Absent optionals are omitted, not sent as explicit nulls.
      expect(consultation.toJson().containsKey('paymentId'), isFalse);
    });
  });
}
