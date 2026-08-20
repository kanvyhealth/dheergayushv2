/**
 * Dart emitter for `packages/client-dart`, the package the Flutter app consumes.
 *
 * There is no Java on the build machine and openapi-generator needs a JVM, so this
 * emits Dart directly from the same IR the TypeScript emitters read. That is also the
 * better answer for the CI diff check: output is a pure function of the spec, with no
 * generator version to drift underneath us.
 */
import {
  type Document,
  type NamedSchema,
  type Operation,
  type TypeNode,
  camelCase,
  enumMemberName,
  pascalCase,
} from './openapi-ir';
import type { GeneratedFile } from './emit-typescript';

function banner(): string {
  return `// GENERATED FILE — DO NOT EDIT.
//
// Produced by \`pnpm generate:clients\` from packages/contracts/openapi.yaml.
// Edit the spec and regenerate. CI regenerates and fails if this file changes,
// which is what stops the Flutter app drifting from the web app (spec 6.2).
`;
}

function docComment(text: string | undefined, indent = ''): string {
  if (!text) return '';
  return (
    text
      .trimEnd()
      .split('\n')
      .map((line) => `${indent}/// ${line}`.trimEnd())
      .join('\n') + '\n'
  );
}

// Dart reserved words that cannot be used as an identifier. Our wire names avoid
// these today; the guard is here so a future spec change fails loudly at generation
// time rather than producing Dart that does not parse.
const DART_RESERVED = new Set([
  'assert', 'break', 'case', 'catch', 'class', 'const', 'continue', 'default', 'do',
  'else', 'enum', 'extends', 'false', 'final', 'finally', 'for', 'if', 'in', 'is',
  'new', 'null', 'rethrow', 'return', 'super', 'switch', 'this', 'throw', 'true',
  'try', 'var', 'void', 'while', 'with', 'index', 'values', 'hashCode', 'runtimeType',
  'toString', 'noSuchMethod',
]);

function dartIdentifier(name: string): string {
  const identifier = camelCase(name);
  return DART_RESERVED.has(identifier) ? `${identifier}_` : identifier;
}

function kindOf(doc: Document, name: string): NamedSchema['kind'] {
  const schema = doc.schemas.find((entry) => entry.name === name);
  if (!schema) throw new Error(`Unknown schema ${name}`);
  return schema.kind;
}

function isFreeformObject(doc: Document, name: string): boolean {
  const schema = doc.schemas.find((entry) => entry.name === name);
  return schema?.kind === 'object' && schema.freeform;
}

// ------------------------------------------------------------- type rendering --

function dartType(node: TypeNode, doc: Document): string {
  switch (node.t) {
    case 'ref':
      return isFreeformObject(doc, node.name) ? 'Map<String, dynamic>' : node.name;
    case 'string':
      return 'String';
    case 'integer':
      return 'int';
    case 'number':
      return 'double';
    case 'boolean':
      return 'bool';
    case 'array':
      return `List<${dartType(node.items, doc)}>`;
    case 'freeform':
      return 'Map<String, dynamic>';
  }
}

/** Expression that converts `source` (a `dynamic` from decoded JSON) into `node`. */
function fromJson(node: TypeNode, source: string, doc: Document): string {
  switch (node.t) {
    case 'ref': {
      if (isFreeformObject(doc, node.name)) return `Map<String, dynamic>.from(${source} as Map)`;
      const kind = kindOf(doc, node.name);
      if (kind === 'enum') return `${node.name}.fromWire(${source} as String)`;
      if (kind === 'object') return `${node.name}.fromJson(${source} as Map<String, dynamic>)`;
      // Alias — the typedef resolves to a primitive, so cast through it.
      const schema = doc.schemas.find((entry) => entry.name === node.name);
      if (schema?.kind === 'alias') return fromJson(schema.type, source, doc);
      return `${source} as ${node.name}`;
    }
    case 'string':
      return `${source} as String`;
    case 'integer':
      return `(${source} as num).toInt()`;
    case 'number':
      return `(${source} as num).toDouble()`;
    case 'boolean':
      return `${source} as bool`;
    case 'array':
      return `(${source} as List<dynamic>).map((dynamic e) => ${fromJson(node.items, 'e', doc)}).toList()`;
    case 'freeform':
      return `Map<String, dynamic>.from(${source} as Map)`;
  }
}

/** Expression that converts `source` (a typed Dart value) into JSON. */
function toJson(node: TypeNode, source: string, doc: Document): string {
  switch (node.t) {
    case 'ref': {
      if (isFreeformObject(doc, node.name)) return source;
      const kind = kindOf(doc, node.name);
      if (kind === 'enum') return `${source}.wire`;
      if (kind === 'object') return `${source}.toJson()`;
      return source;
    }
    case 'array':
      return `${source}.map((${dartType(node.items, doc)} e) => ${toJson(node.items, 'e', doc)}).toList()`;
    default:
      return source;
  }
}

// -------------------------------------------------------------------- models --

function emitModels(doc: Document): GeneratedFile {
  const parts: string[] = [banner(), '\n'];

  for (const schema of doc.orderedSchemas) {
    if (schema.kind === 'alias') {
      parts.push('\n');
      parts.push(docComment(schema.description));
      parts.push(`typedef ${schema.name} = ${dartType(schema.type, doc)};\n`);
      continue;
    }

    if (schema.kind === 'enum') {
      parts.push('\n');
      parts.push(docComment(schema.description));
      parts.push(`enum ${schema.name} {\n`);
      parts.push(
        schema.values
          .map((value) => `  ${enumMemberName(value)}(${JSON.stringify(value)})`)
          .join(',\n') + ';\n',
      );
      parts.push(`
  const ${schema.name}(this.wire);

  /// The value that travels on the wire. Never switch on \`name\`.
  final String wire;

  static ${schema.name} fromWire(String value) {
    for (final ${schema.name} member in values) {
      if (member.wire == value) return member;
    }
    throw ArgumentError.value(value, 'value', 'Unknown ${schema.name}');
  }
}
`);
      continue;
    }

    if (schema.freeform) continue; // rendered as Map<String, dynamic> at every use site

    parts.push('\n');
    parts.push(docComment(schema.description));
    parts.push(`class ${schema.name} {\n`);

    // Constructor.
    parts.push(`  const ${schema.name}({\n`);
    for (const property of schema.properties) {
      const optional = !property.required || property.nullable;
      parts.push(`    ${optional ? '' : 'required '}this.${dartIdentifier(property.name)},\n`);
    }
    parts.push(`  });\n\n`);

    // fromJson.
    parts.push(`  factory ${schema.name}.fromJson(Map<String, dynamic> json) => ${schema.name}(\n`);
    for (const property of schema.properties) {
      const optional = !property.required || property.nullable;
      const access = `json[${JSON.stringify(property.name)}]`;
      const expression = fromJson(property.type, access, doc);
      parts.push(
        optional
          ? `        ${dartIdentifier(property.name)}: ${access} == null ? null : ${expression},\n`
          : `        ${dartIdentifier(property.name)}: ${expression},\n`,
      );
    }
    parts.push(`      );\n\n`);

    // Fields.
    for (const property of schema.properties) {
      const optional = !property.required || property.nullable;
      parts.push(docComment(property.description, '  '));
      parts.push(
        `  final ${dartType(property.type, doc)}${optional ? '?' : ''} ${dartIdentifier(property.name)};\n`,
      );
    }

    // toJson — nulls are omitted rather than sent, so a PATCH body means
    // "these fields" and not "null out everything I did not set".
    parts.push(`\n  Map<String, dynamic> toJson() {\n`);
    parts.push(`    final Map<String, dynamic> json = <String, dynamic>{};\n`);
    for (const property of schema.properties) {
      const optional = !property.required || property.nullable;
      const field = dartIdentifier(property.name);
      const key = JSON.stringify(property.name);
      if (optional) {
        parts.push(`    if (${field} != null) json[${key}] = ${toJson(property.type, `${field}!`, doc)};\n`);
      } else {
        parts.push(`    json[${key}] = ${toJson(property.type, field, doc)};\n`);
      }
    }
    parts.push(`    return json;\n  }\n`);
    parts.push(`}\n`);
  }

  // Socket event names.
  parts.push(`
/// Socket.io namespace. The handshake carries the same JWT as REST.
const String kSocketNamespace = ${JSON.stringify(doc.socketNamespace)};
`);

  for (const direction of ['clientToServer', 'serverToClient'] as const) {
    const events = doc.socketEvents.filter((event) => event.direction === direction);
    if (events.length === 0) continue;

    const className = direction === 'clientToServer' ? 'ClientEvents' : 'ServerEvents';
    parts.push(`
/// ${direction === 'clientToServer' ? 'Client -> server' : 'Server -> client'} event names.
${
  direction === 'clientToServer'
    ? '/// None of these mutate state — that is a REST call (CLAUDE.md rule 3).\n'
    : '/// Each has a REST equivalent, so a client that missed one recovers by polling.\n'
}abstract final class ${className} {
`);
    for (const event of events) {
      const note = [event.description, event.restEquivalent && `REST: ${event.restEquivalent}`]
        .filter(Boolean)
        .join(' ');
      parts.push(docComment(note || undefined, '  '));
      parts.push(`  static const String ${camelCase(event.constant)} = ${JSON.stringify(event.name)};\n`);
    }
    parts.push(`}\n`);
  }

  return { path: 'packages/client-dart/lib/src/models.dart', contents: parts.join('') };
}

// ----------------------------------------------------------------- constants --

function emitConstants(doc: Document): GeneratedFile {
  const constants = doc.sharedConstants;
  const number = (key: string): number => {
    const value = constants[key];
    if (typeof value !== 'number') {
      throw new Error(`x-shared-constants.${key} must be a number`);
    }
    return value;
  };
  const text = (key: string): string => {
    const value = constants[key];
    if (typeof value !== 'string') {
      throw new Error(`x-shared-constants.${key} must be a string`);
    }
    return value;
  };

  return {
    path: 'packages/client-dart/lib/src/constants.dart',
    contents: `${banner()}
import 'dart:convert';

import 'package:crypto/crypto.dart';

/// How long a doctor has to accept before the timeout job fires (spec 6.1).
const int kConsultationTimeoutMs = ${number('CONSULTATION_TIMEOUT_MS')};

/// A doctor whose last heartbeat is older than this is treated as offline.
const int kPresenceGraceMs = ${number('PRESENCE_GRACE_MS')};

/// How often a connected doctor emits \`presence:heartbeat\`.
const int kHeartbeatIntervalMs = ${number('HEARTBEAT_INTERVAL_MS')};

/// Follow-up plan validity, counted from the source consultation's \`endedAt\`.
const int kFollowUpPlanDays = ${number('FOLLOW_UP_PLAN_DAYS')};

/// Free calls granted by a follow-up plan.
const int kFollowUpFreeCalls = ${number('FOLLOW_UP_FREE_CALLS')};

/// Socket-loss fallback poll interval for the patient's waiting screen (spec 6.1).
const int kConsultationPollIntervalMs = ${number('CONSULTATION_POLL_INTERVAL_MS')};

/// See [roomId].
const String kRoomIdPrefix = ${JSON.stringify(text('ROOM_ID_PREFIX'))};

/// Agora rejects 0 — it means "assign me a UID" — so the usable range starts at 1.
const int kAgoraUidMin = ${number('AGORA_UID_MIN')};

/// Agora UIDs are a 32-bit unsigned value, but Dart and Java ints are signed.
const int kAgoraUidMax = ${number('AGORA_UID_MAX')};

/// The Socket.io room and the Agora channel for a consultation.
///
/// One function, two names, because they are the same string by design — a call is
/// a room and a room is a channel. If they ever diverge, the two participants land
/// in different places and each sees an empty call.
String roomId(String consultationId) => '\$kRoomIdPrefix\$consultationId';

/// Identical to [roomId]. Kept as a separate name because call sites read better.
String agoraChannel(String consultationId) => roomId(consultationId);

/// Derives a stable Agora UID from a user id.
///
/// SHA-256 the id, take the first 4 bytes as a big-endian uint32, and map it into
/// Agora's usable range 1..2^31-1.
///
/// This must produce byte-identical results to the TypeScript \`agoraUid\` in
/// \`packages/contracts/src/constants.ts\`. Both are pinned by
/// \`packages/contracts/shared/uid-vectors.json\`, which both test suites read, so a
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
  static String user(String userId) => 'user:\$userId';
  static String doctor(String doctorId) => 'doctor:\$doctorId';
  static String consultation(String consultationId) => 'consultation:\$consultationId';
}
`,
  };
}

// ---------------------------------------------------------------------- http --

function emitHttp(): GeneratedFile {
  return {
    path: 'packages/client-dart/lib/src/http.dart',
    contents: `${banner()}
import 'dart:async';
import 'dart:convert';

import 'package:http/http.dart' as http;

/// Thrown for every non-2xx response. Switch on [code], never on [message].
class ApiException implements Exception {
  ApiException(this.status, this.code, this.message, [this.details, this.payload]);

  final int status;
  final String code;
  final String message;
  final Object? details;

  /// The decoded response body, whatever shape it had. Usually the error envelope,
  /// but a few endpoints answer a non-2xx with real data — GET /health returns the
  /// full report with 503 so a status page can say *which* dependency is down.
  final Object? payload;

  /// True when the API has not implemented this endpoint yet.
  bool get isNotImplemented => status == 501;

  @override
  String toString() => 'ApiException(\$status, \$code): \$message';
}

/// Thrown when the request never produced a response — offline, DNS, timeout.
class NetworkException implements Exception {
  NetworkException(this.message, [this.cause]);

  final String message;
  final Object? cause;

  @override
  String toString() => 'NetworkException: \$message';
}

/// Per-request overrides.
class RequestOptions {
  const RequestOptions({this.idempotencyKey, this.headers, this.timeout});

  /// A retried mutation carrying the same key returns the original result rather
  /// than performing the operation twice.
  final String? idempotencyKey;
  final Map<String, String>? headers;
  final Duration? timeout;
}

/// Shared transport for the generated API methods.
class ApiTransport {
  ApiTransport({
    required this.baseUrl,
    this.accessTokenProvider,
    http.Client? httpClient,
    this.defaultHeaders = const <String, String>{},
    this.timeout = const Duration(seconds: 15),
  }) : _http = httpClient ?? http.Client();

  /// Including the \`/v1\` prefix, without a trailing slash.
  final String baseUrl;

  /// Called before every authenticated request. Async so a caller can refresh an
  /// expired access token without the client knowing how tokens are stored.
  final Future<String?> Function()? accessTokenProvider;

  final Map<String, String> defaultHeaders;
  final Duration timeout;
  final http.Client _http;

  void close() => _http.close();

  Future<dynamic> send(
    String method,
    String path, {
    Map<String, dynamic>? query,
    Map<String, String>? headers,
    Object? body,
    RequestOptions? options,
  }) async {
    final Map<String, String> resolvedQuery = <String, String>{};
    query?.forEach((String key, dynamic value) {
      if (value == null) return;
      resolvedQuery[key] = value.toString();
    });

    final Uri uri = Uri.parse('\$baseUrl\$path').replace(
      queryParameters: resolvedQuery.isEmpty ? null : resolvedQuery,
    );

    final Map<String, String> resolvedHeaders = <String, String>{
      'Accept': 'application/json',
      ...defaultHeaders,
      if (headers != null) ...headers,
      if (options?.headers != null) ...options!.headers!,
    };

    if (body != null) resolvedHeaders['Content-Type'] = 'application/json';

    final String? token = await accessTokenProvider?.call();
    if (token != null && token.isNotEmpty) {
      resolvedHeaders['Authorization'] = 'Bearer \$token';
    }

    final String? idempotencyKey = options?.idempotencyKey;
    if (idempotencyKey != null) resolvedHeaders['Idempotency-Key'] = idempotencyKey;

    final http.Request request = http.Request(method.toUpperCase(), uri)
      ..headers.addAll(resolvedHeaders);
    if (body != null) request.body = jsonEncode(body);

    http.Response response;
    try {
      final http.StreamedResponse streamed =
          await _http.send(request).timeout(options?.timeout ?? timeout);
      response = await http.Response.fromStream(streamed);
    } on TimeoutException catch (error) {
      throw NetworkException('The request timed out.', error);
    } catch (error) {
      throw NetworkException('The request could not be sent.', error);
    }

    if (response.statusCode == 204 || response.body.isEmpty) {
      if (response.statusCode >= 400) {
        throw ApiException(
          response.statusCode,
          'UNKNOWN_ERROR',
          'Request failed with status \${response.statusCode}.',
        );
      }
      return null;
    }

    dynamic payload;
    try {
      payload = jsonDecode(response.body);
    } catch (_) {
      payload = null;
    }

    if (response.statusCode >= 400) {
      String code = 'UNKNOWN_ERROR';
      String message = 'Request failed with status \${response.statusCode}.';
      Object? details;

      if (payload is Map<String, dynamic> && payload['error'] is Map<String, dynamic>) {
        final Map<String, dynamic> error = payload['error'] as Map<String, dynamic>;
        code = error['code'] as String? ?? code;
        message = error['message'] as String? ?? message;
        details = error['details'];
      }

      throw ApiException(response.statusCode, code, message, details, payload);
    }

    return payload;
  }
}
`,
  };
}

// ----------------------------------------------------------------- api class --

function dartPathExpression(operation: Operation): string {
  if (!operation.path.includes('{')) return `'${operation.path}'`;
  const template = operation.path.replace(
    /\{([^}]+)\}/g,
    (_match, name: string) => `\${Uri.encodeComponent(${dartIdentifier(name)}.toString())}`,
  );
  return `'${template}'`;
}

function emitApi(doc: Document): GeneratedFile {
  const parts: string[] = [banner()];
  parts.push(`
import 'http.dart';
import 'models.dart';

/// The only way the Flutter app talks to the API. Hand-written HTTP calls against
/// these routes are not permitted (CLAUDE.md rule 7) — add the endpoint to
/// \`openapi.yaml\` and regenerate instead.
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
`);

  for (const operation of doc.operations) {
    const returnType = operation.response ? dartType(operation.response, doc) : 'void';
    const summary = [
      `${operation.method.toUpperCase()} ${operation.path}`,
      operation.summary,
      operation.description,
      operation.authenticated ? undefined : 'No authentication required.',
    ]
      .filter(Boolean)
      .join('\n\n');

    parts.push('\n');
    parts.push(docComment(summary, '  '));

    const args: string[] = [];
    for (const param of operation.params) {
      if (param.location === 'header' && param.name === 'Idempotency-Key') continue;
      const type = dartType(param.type, doc);
      args.push(
        param.required
          ? `    required ${type} ${dartIdentifier(param.name)},`
          : `    ${type}? ${dartIdentifier(param.name)},`,
      );
    }
    if (operation.requestBody) {
      const type = dartType(operation.requestBody.type, doc);
      args.push(
        operation.requestBody.required ? `    required ${type} body,` : `    ${type}? body,`,
      );
    }
    args.push(`    RequestOptions? options,`);

    parts.push(`  Future<${returnType}> ${operation.operationId}({\n${args.join('\n')}\n  }) async {\n`);
    parts.push(`    final dynamic result = await transport.send(\n`);
    parts.push(`      '${operation.method}',\n`);
    parts.push(`      ${dartPathExpression(operation)},\n`);

    const queryParams = operation.params.filter((param) => param.location === 'query');
    if (queryParams.length > 0) {
      parts.push(`      query: <String, dynamic>{\n`);
      for (const param of queryParams) {
        const identifier = dartIdentifier(param.name);
        const value =
          param.type.t === 'ref' && kindOf(doc, param.type.name) === 'enum'
            ? `${identifier}?.wire`
            : identifier;
        parts.push(`        ${JSON.stringify(param.name)}: ${value},\n`);
      }
      parts.push(`      },\n`);
    }

    const headerParams = operation.params.filter(
      (param) => param.location === 'header' && param.name !== 'Idempotency-Key',
    );
    if (headerParams.length > 0) {
      parts.push(`      headers: <String, String>{\n`);
      for (const param of headerParams) {
        parts.push(
          `        ${JSON.stringify(param.name)}: ${dartIdentifier(param.name)}.toString(),\n`,
        );
      }
      parts.push(`      },\n`);
    }

    if (operation.requestBody) {
      const bodyExpression =
        operation.requestBody.required
          ? toJson(operation.requestBody.type, 'body', doc)
          : `body == null ? null : ${toJson(operation.requestBody.type, 'body', doc)}`;
      parts.push(`      body: ${bodyExpression},\n`);
    }

    parts.push(`      options: options,\n`);
    parts.push(`    );\n`);

    if (operation.response) {
      parts.push(`    return ${fromJson(operation.response, 'result', doc)};\n`);
    }

    parts.push(`  }\n`);
  }

  parts.push(`}\n`);

  return { path: 'packages/client-dart/lib/src/api.dart', contents: parts.join('') };
}

// -------------------------------------------------------------------- package --

function emitTests(doc: Document): GeneratedFile[] {
  const enumSample = doc.schemas.find(
    (schema): schema is Extract<NamedSchema, { kind: 'enum' }> =>
      schema.kind === 'enum' && schema.name === 'ConsultationStatus',
  );
  if (!enumSample) throw new Error('ConsultationStatus is missing from the spec.');

  return [
    {
      path: 'packages/client-dart/test/uid_vectors_test.dart',
      contents: `${banner()}
import 'dart:convert';
import 'dart:io';

import 'package:dheergayush_client/dheergayush_client.dart';
import 'package:test/test.dart';

/// The fixture is deliberately shared with the TypeScript suite rather than
/// duplicated. Both languages read the same 20 pairs, so a change to either
/// implementation of \`agoraUid\` fails CI in both.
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
          reason: 'agoraUid diverged from the shared fixture for "\$userId". '
              'The patient and the Vaidya would land in different Agora rooms.',
        );
      }
    });

    test('always lands inside Agora\\'s usable range', () {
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
`,
    },
    {
      path: 'packages/client-dart/test/models_test.dart',
      contents: `${banner()}
import 'package:dheergayush_client/dheergayush_client.dart';
import 'package:test/test.dart';

void main() {
  group('generated enums', () {
    test('ConsultationStatus round-trips every wire value', () {
      const List<String> wire = <String>[
${enumSample.values.map((value) => `        ${JSON.stringify(value)},`).join('\n')}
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
`,
    },
  ];
}

export function emitDartClient(doc: Document): GeneratedFile[] {
  const files: GeneratedFile[] = [emitModels(doc), emitConstants(doc), emitHttp(), emitApi(doc)];

  files.push({
    path: 'packages/client-dart/lib/dheergayush_client.dart',
    contents: `${banner()}
/// \`dheergayush_client\` — the generated Dart client for the Dheergayush API.
///
/// The Flutter app depends on this package and nothing else for API access.
library dheergayush_client;

export 'src/api.dart';
export 'src/constants.dart';
export 'src/http.dart';
export 'src/models.dart';
`,
  });

  files.push({
    path: 'packages/client-dart/pubspec.yaml',
    contents: `# GENERATED FILE — DO NOT EDIT. See packages/contracts/openapi.yaml.
name: dheergayush_client
description: Generated Dart client for the Dheergayush API. Do not edit by hand.
version: ${doc.version}
publish_to: none

environment:
  sdk: '>=3.4.0 <4.0.0'

dependencies:
  crypto: ^3.0.3
  http: ^1.2.0

dev_dependencies:
  test: ^1.25.0
`,
  });

  files.push({
    path: 'packages/client-dart/analysis_options.yaml',
    contents: `# GENERATED FILE — DO NOT EDIT.
analyzer:
  language:
    strict-casts: true
    strict-raw-types: true
`,
  });

  files.push({
    path: 'packages/client-dart/.gitignore',
    contents: `.dart_tool/
pubspec.lock
`,
  });

  files.push({
    path: 'packages/client-dart/README.md',
    contents: `# dheergayush_client

**Generated. Do not edit.**

Every file here is produced by \`pnpm generate:clients\` from
\`packages/contracts/openapi.yaml\`. CI regenerates and fails on a non-empty diff, so a
local edit will not survive and will break the build for everyone else.

To change the client, change the spec:

\`\`\`
packages/contracts/openapi.yaml   # edit
pnpm generate:clients             # regenerate Dart + TS together
\`\`\`

## Use from Flutter

\`\`\`dart
final DheergayushClient api = DheergayushClient.forBaseUrl(
  'https://api.dheergayush.net/v1',
  accessTokenProvider: () async => session.accessToken,
);

final Consultation consultation =
    await api.getConsultation(consultationId: id);
\`\`\`

Errors arrive as \`ApiException\` with a stable \`code\`. Switch on the code, never the
message.

## Tests

\`\`\`
dart pub get
dart test
\`\`\`

\`test/uid_vectors_test.dart\` reads \`packages/contracts/shared/uid-vectors.json\` —
the same fixture the TypeScript suite reads. That file is the guard against the
Agora UID derivations drifting apart, which is silent at runtime and looks exactly
like "the other person never joined".
`,
  });

  files.push(...emitTests(doc));

  return files;
}

export { pascalCase };
