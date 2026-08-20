# dheergayush_client

**Generated. Do not edit.**

Every file here is produced by `pnpm generate:clients` from
`packages/contracts/openapi.yaml`. CI regenerates and fails on a non-empty diff, so a
local edit will not survive and will break the build for everyone else.

To change the client, change the spec:

```
packages/contracts/openapi.yaml   # edit
pnpm generate:clients             # regenerate Dart + TS together
```

## Use from Flutter

```dart
final DheergayushClient api = DheergayushClient.forBaseUrl(
  'https://api.dheergayush.net/v1',
  accessTokenProvider: () async => session.accessToken,
);

final Consultation consultation =
    await api.getConsultation(consultationId: id);
```

Errors arrive as `ApiException` with a stable `code`. Switch on the code, never the
message.

## Tests

```
dart pub get
dart test
```

`test/uid_vectors_test.dart` reads `packages/contracts/shared/uid-vectors.json` —
the same fixture the TypeScript suite reads. That file is the guard against the
Agora UID derivations drifting apart, which is silent at runtime and looks exactly
like "the other person never joined".
