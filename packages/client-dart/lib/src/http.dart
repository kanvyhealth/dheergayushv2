// GENERATED FILE — DO NOT EDIT.
//
// Produced by `pnpm generate:clients` from packages/contracts/openapi.yaml.
// Edit the spec and regenerate. CI regenerates and fails if this file changes,
// which is what stops the Flutter app drifting from the web app (spec 6.2).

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
  String toString() => 'ApiException($status, $code): $message';
}

/// Thrown when the request never produced a response — offline, DNS, timeout.
class NetworkException implements Exception {
  NetworkException(this.message, [this.cause]);

  final String message;
  final Object? cause;

  @override
  String toString() => 'NetworkException: $message';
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

  /// Including the `/v1` prefix, without a trailing slash.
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

    final Uri uri = Uri.parse('$baseUrl$path').replace(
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
      resolvedHeaders['Authorization'] = 'Bearer $token';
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
          'Request failed with status ${response.statusCode}.',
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
      String message = 'Request failed with status ${response.statusCode}.';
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
