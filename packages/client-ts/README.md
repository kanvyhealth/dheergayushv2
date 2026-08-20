# @dheergayush/client-ts

**Generated. Do not edit.**

Every file under `src/` is produced by `pnpm generate:clients` from
`packages/contracts/openapi.yaml`. CI regenerates and fails on a non-empty diff, so
a local edit here will not survive and will fail the build for everyone else.

To change the client, change the spec:

```
packages/contracts/openapi.yaml   # edit
pnpm generate:clients             # regenerate TS + Dart together
```

## Use

```ts
import { DheergayushClient } from '@dheergayush/client-ts';

const api = new DheergayushClient({
  baseUrl: process.env.API_URL + '/v1',
  getAccessToken: () => session?.accessToken,
});

const health = await api.getHealth();
```

Errors arrive as `ApiError` with a stable `code`. Switch on the code, never the
message.
