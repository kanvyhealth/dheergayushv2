/**
 * TypeScript emitters: the model types, the Zod schemas the API validates DTOs with,
 * and the `@dheergayush/client-ts` package.
 *
 * Everything written here is a build artifact. The banner says so in the file itself,
 * because the first instinct on finding a wrong type is to fix it in place, and that
 * fix would vanish on the next `pnpm generate:clients` — or worse, survive locally and
 * diverge from Dart.
 */
import {
  type Document,
  type NamedSchema,
  type Operation,
  type TypeNode,
  camelCase,
  enumMemberName,
  pascalCase,
  resolveAlias,
  schemaKind,
} from './openapi-ir';

export interface GeneratedFile {
  /** Repo-relative, forward slashes. */
  path: string;
  contents: string;
}

function banner(source: string): string {
  return `/* eslint-disable */
/**
 * GENERATED FILE — DO NOT EDIT.
 *
 * Produced by \`pnpm generate:clients\` from ${source}.
 * Edit the spec and regenerate. CI regenerates and fails if this file changes,
 * which is what stops the web app and the Flutter app drifting apart (spec 6.2).
 */
`;
}

function docComment(text: string | undefined, indent = ''): string {
  if (!text) return '';
  const lines = text.trimEnd().split('\n');
  if (lines.length === 1) return `${indent}/** ${lines[0]!.trim()} */\n`;
  return `${indent}/**\n${lines.map((line) => `${indent} * ${line}`.trimEnd()).join('\n')}\n${indent} */\n`;
}

// ------------------------------------------------------------- type rendering --

function tsType(node: TypeNode, doc: Document): string {
  switch (node.t) {
    case 'ref':
      return node.name;
    case 'string':
      return 'string';
    case 'integer':
      return node.enum ? node.enum.join(' | ') : 'number';
    case 'number':
      return 'number';
    case 'boolean':
      return 'boolean';
    case 'array': {
      const inner = tsType(node.items, doc);
      return inner.includes('|') ? `Array<${inner}>` : `${inner}[]`;
    }
    case 'freeform':
      return 'Record<string, unknown>';
  }
}

function zodType(node: TypeNode, doc: Document): string {
  switch (node.t) {
    case 'ref':
      return `${camelCase(node.name)}Schema`;
    case 'string': {
      let expression = 'z.string()';
      if (node.format === 'email') expression += '.email()';
      if (node.format === 'uri') expression += '.url()';
      if (node.format === 'date-time') expression += '.datetime({ offset: true })';
      if (node.minLength !== undefined) expression += `.min(${node.minLength})`;
      if (node.maxLength !== undefined) expression += `.max(${node.maxLength})`;
      if (node.pattern !== undefined) {
        expression += `.regex(new RegExp(${JSON.stringify(node.pattern)}))`;
      }
      return expression;
    }
    case 'integer': {
      if (node.enum) {
        return `z.union([${node.enum.map((value) => `z.literal(${value})`).join(', ')}])`;
      }
      let expression = 'z.number().int()';
      if (node.minimum !== undefined) expression += `.min(${node.minimum})`;
      if (node.maximum !== undefined) expression += `.max(${node.maximum})`;
      return expression;
    }
    case 'number': {
      let expression = 'z.number()';
      if (node.minimum !== undefined) expression += `.min(${node.minimum})`;
      if (node.maximum !== undefined) expression += `.max(${node.maximum})`;
      return expression;
    }
    case 'boolean':
      return 'z.boolean()';
    case 'array':
      return `z.array(${zodType(node.items, doc)})`;
    case 'freeform':
      return 'z.record(z.unknown())';
  }
}

// -------------------------------------------------------------------- models --

export function emitModels(doc: Document): GeneratedFile {
  const parts: string[] = [banner('packages/contracts/openapi.yaml')];

  for (const schema of doc.orderedSchemas) {
    parts.push('\n');

    if (schema.kind === 'enum') {
      parts.push(docComment(schema.description));
      parts.push(`export const ${schema.name} = {\n`);
      for (const value of schema.values) {
        parts.push(`  ${enumMemberName(value)}: ${JSON.stringify(value)},\n`);
      }
      parts.push(`} as const;\n\n`);
      parts.push(
        `export type ${schema.name} = (typeof ${schema.name})[keyof typeof ${schema.name}];\n\n`,
      );
      parts.push(
        `/** Every member, in spec order. Useful for exhaustive UI lists and tests. */\n` +
          `export const ${constantCase(schema.name)}_VALUES = [\n` +
          schema.values.map((value) => `  ${JSON.stringify(value)},\n`).join('') +
          `] as const;\n`,
      );
      continue;
    }

    if (schema.kind === 'alias') {
      parts.push(docComment(schema.description));
      parts.push(`export type ${schema.name} = ${tsType(schema.type, doc)};\n`);
      continue;
    }

    parts.push(docComment(schema.description));
    if (schema.freeform) {
      parts.push(`export type ${schema.name} = Record<string, unknown>;\n`);
      continue;
    }

    parts.push(`export interface ${schema.name} {\n`);
    for (const property of schema.properties) {
      parts.push(docComment(property.description, '  '));
      const optional = property.required ? '' : '?';
      const nullable = property.nullable ? ' | null' : '';
      parts.push(`  ${property.name}${optional}: ${tsType(property.type, doc)}${nullable};\n`);
    }
    parts.push(`}\n`);
  }

  // Socket event names. Emitted as constants so no call site spells one by hand —
  // a typo in an event name is silent on both ends.
  parts.push(`\n/** Socket.io namespace. The handshake carries the same JWT as REST. */\n`);
  parts.push(`export const SOCKET_NAMESPACE = ${JSON.stringify(doc.socketNamespace)};\n`);

  for (const direction of ['clientToServer', 'serverToClient'] as const) {
    const events = doc.socketEvents.filter((event) => event.direction === direction);
    if (events.length === 0) continue;

    const label = direction === 'clientToServer' ? 'CLIENT' : 'SERVER';
    parts.push(
      `\n/**\n * ${direction === 'clientToServer' ? 'Client -> server' : 'Server -> client'} events.\n` +
        (direction === 'clientToServer'
          ? ` * None of these mutate state — that is a REST call (CLAUDE.md rule 3).\n`
          : ` * Each has a REST equivalent, listed per event, so a client that missed one\n * recovers by polling (spec P3).\n`) +
        ` */\n`,
    );
    parts.push(`export const ${label}_EVENTS = {\n`);
    for (const event of events) {
      const note = [event.description, event.restEquivalent && `REST: ${event.restEquivalent}`]
        .filter(Boolean)
        .join(' ');
      parts.push(docComment(note || undefined, '  '));
      parts.push(`  ${event.constant}: ${JSON.stringify(event.name)},\n`);
    }
    parts.push(`} as const;\n`);
  }

  parts.push(`\n/** Payload type for each server -> client event. */\n`);
  parts.push(`export interface ServerEventPayloads {\n`);
  for (const event of doc.socketEvents.filter((e) => e.direction === 'serverToClient')) {
    parts.push(`  ${JSON.stringify(event.name)}: ${event.payload};\n`);
  }
  parts.push(`}\n`);

  parts.push(`\n/** Payload type for each client -> server event. */\n`);
  parts.push(`export interface ClientEventPayloads {\n`);
  for (const event of doc.socketEvents.filter((e) => e.direction === 'clientToServer')) {
    parts.push(`  ${JSON.stringify(event.name)}: ${event.payload};\n`);
  }
  parts.push(`}\n`);

  return { path: 'packages/contracts/src/generated/models.ts', contents: parts.join('') };
}

function constantCase(value: string): string {
  return value.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toUpperCase();
}

// ----------------------------------------------------------------- zod schemas --

export function emitZodSchemas(doc: Document): GeneratedFile {
  const parts: string[] = [banner('packages/contracts/openapi.yaml')];

  parts.push(`import { z } from 'zod';\n\n`);
  parts.push(`import type * as models from './models';\n`);
  parts.push(`
/**
 * Every DTO the API validates is defined here and nowhere else. NestJS controllers
 * use these through \`ZodValidationPipe\`; they do not declare a second, hand-written
 * shape with class-validator decorators (CLAUDE.md conventions).
 *
 * \`Exact\` below is a compile-time proof that each schema still describes the same
 * type as its generated model. If the two ever drift, \`pnpm typecheck\` fails here
 * rather than a client failing in production.
 */
type Exact<A, B> = [A] extends [B] ? ([B] extends [A] ? true : never) : never;
`);

  const checks: string[] = [];

  for (const schema of doc.orderedSchemas) {
    parts.push('\n');
    const constName = `${camelCase(schema.name)}Schema`;

    if (schema.kind === 'enum') {
      parts.push(docComment(schema.description));
      parts.push(
        `export const ${constName} = z.enum([\n` +
          schema.values.map((value) => `  ${JSON.stringify(value)},\n`).join('') +
          `]);\n`,
      );
      checks.push(schema.name);
      continue;
    }

    if (schema.kind === 'alias') {
      parts.push(docComment(schema.description));
      parts.push(`export const ${constName} = ${zodType(schema.type, doc)};\n`);
      checks.push(schema.name);
      continue;
    }

    parts.push(docComment(schema.description));

    if (schema.freeform) {
      parts.push(`export const ${constName} = z.record(z.unknown());\n`);
      checks.push(schema.name);
      continue;
    }

    parts.push(`export const ${constName} = z.object({\n`);
    for (const property of schema.properties) {
      let expression = zodType(property.type, doc);
      if (property.nullable) expression += '.nullable()';
      if (!property.required) expression += '.optional()';
      parts.push(`  ${quoteKey(property.name)}: ${expression},\n`);
    }
    parts.push(`});\n`);
    checks.push(schema.name);
  }

  parts.push(`\n// --- drift guards -----------------------------------------------------------\n`);
  parts.push(`// Each line fails to compile if the schema and the model disagree.\n`);
  for (const name of checks) {
    parts.push(
      `const _exact${name}: Exact<z.infer<typeof ${camelCase(name)}Schema>, models.${name}> = true;\n`,
    );
  }
  parts.push(`\nexport type { models };\n`);

  return { path: 'packages/contracts/src/generated/schemas.ts', contents: parts.join('') };
}

function quoteKey(name: string): string {
  return /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(name) ? name : JSON.stringify(name);
}

// ------------------------------------------------------------------ constants --

export function emitGeneratedIndex(): GeneratedFile {
  return {
    path: 'packages/contracts/src/generated/index.ts',
    contents: `${banner('packages/contracts/openapi.yaml')}
export * from './models';
`,
  };
}

/**
 * The numeric shared constants, taken from \`x-shared-constants\` in the spec. The
 * hand-written \`constants.ts\` declares the same values and is asserted against this
 * file in the unit suite, so the YAML stays the single source even for the values
 * that are used as plain TypeScript constants.
 */
export function emitSharedConstants(doc: Document): GeneratedFile {
  const parts = [banner('packages/contracts/openapi.yaml (x-shared-constants)')];
  parts.push(`\nexport const SHARED_CONSTANTS = {\n`);
  for (const [key, value] of Object.entries(doc.sharedConstants)) {
    parts.push(`  ${key}: ${JSON.stringify(value)},\n`);
  }
  parts.push(`} as const;\n`);
  return { path: 'packages/contracts/src/generated/shared-constants.ts', contents: parts.join('') };
}

// ----------------------------------------------------------------- ts client --

function paramsInterfaceName(operation: Operation): string {
  return `${pascalCase(operation.operationId)}Params`;
}

function operationNeedsParams(operation: Operation): boolean {
  return operation.params.length > 0 || operation.requestBody !== undefined;
}

function pathExpression(operation: Operation): string {
  if (!operation.path.includes('{')) return `'${operation.path}'`;

  const template = operation.path.replace(
    /\{([^}]+)\}/g,
    (_match, name: string) => `\${encodeURIComponent(String(params.${camelCase(name)}))}`,
  );
  return `\`${template}\``;
}

export function emitTsClient(doc: Document): GeneratedFile[] {
  const files: GeneratedFile[] = [];

  files.push({
    path: 'packages/client-ts/src/http.ts',
    contents: `${banner('packages/contracts/openapi.yaml')}
import type { ErrorEnvelope } from '@dheergayush/contracts';

/** Thrown for every non-2xx response. Switch on \`code\`, never on \`message\`. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
    /**
     * The decoded response body, whatever shape it had. Usually the error envelope,
     * but a few endpoints answer a non-2xx with real data — \`GET /health\` returns
     * the full report with 503 so a status page can say *which* dependency is down.
     */
    readonly payload?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }

  /** True when the API has not implemented this endpoint yet. */
  get isNotImplemented(): boolean {
    return this.status === 501;
  }
}

/** Thrown when the request never produced a response — offline, DNS, timeout. */
export class NetworkError extends Error {
  constructor(message: string, override readonly cause?: unknown) {
    super(message);
    this.name = 'NetworkError';
  }
}

export interface ClientOptions {
  /** Including the \`/v1\` prefix, without a trailing slash. */
  baseUrl: string;
  /**
   * Called before every authenticated request. Async so a caller can refresh an
   * expired access token without the client knowing how tokens are stored.
   */
  getAccessToken?: () => string | null | undefined | Promise<string | null | undefined>;
  /** Injected for tests and for server-side rendering. Defaults to global fetch. */
  fetch?: typeof globalThis.fetch;
  defaultHeaders?: Record<string, string>;
  /** Per-request timeout. Defaults to 15s. */
  timeoutMs?: number;
}

export interface RequestOptions {
  signal?: AbortSignal;
  /**
   * Retry-safe mutations carry this; the server returns the original result rather
   * than performing the operation twice.
   */
  idempotencyKey?: string;
  headers?: Record<string, string>;
  /** Passed through to fetch. Next.js reads \`cache\` and \`next\` from here. */
  init?: RequestInit;
}

export interface InternalRequest {
  method: string;
  path: string;
  query?: Record<string, unknown>;
  headers?: Record<string, string>;
  body?: unknown;
  options?: RequestOptions;
}

function buildQuery(query: Record<string, unknown> | undefined): string {
  if (!query) return '';

  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null) continue;
    if (Array.isArray(value)) {
      for (const entry of value) search.append(key, String(entry));
    } else {
      search.append(key, String(value));
    }
  }

  const rendered = search.toString();
  return rendered ? \`?\${rendered}\` : '';
}

export async function performRequest<T>(
  clientOptions: ClientOptions,
  request: InternalRequest,
): Promise<T> {
  const fetchImpl = clientOptions.fetch ?? globalThis.fetch;
  const url = \`\${clientOptions.baseUrl}\${request.path}\${buildQuery(request.query)}\`;

  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...clientOptions.defaultHeaders,
    ...request.headers,
    ...request.options?.headers,
  };

  if (request.body !== undefined) headers['Content-Type'] = 'application/json';

  const token = await clientOptions.getAccessToken?.();
  if (token) headers['Authorization'] = \`Bearer \${token}\`;

  if (request.options?.idempotencyKey) {
    headers['Idempotency-Key'] = request.options.idempotencyKey;
  }

  // A caller-supplied signal wins; otherwise apply the client timeout so a hung
  // request cannot pin a server-rendered page open indefinitely.
  const signal =
    request.options?.signal ?? AbortSignal.timeout(clientOptions.timeoutMs ?? 15_000);

  let response: Response;
  try {
    response = await fetchImpl(url, {
      ...request.options?.init,
      method: request.method.toUpperCase(),
      headers,
      body: request.body === undefined ? undefined : JSON.stringify(request.body),
      signal,
    });
  } catch (error) {
    throw new NetworkError(
      error instanceof Error ? error.message : 'The request could not be sent.',
      error,
    );
  }

  if (response.status === 204) return undefined as T;

  const text = await response.text();
  let payload: unknown;
  try {
    payload = text ? JSON.parse(text) : undefined;
  } catch {
    payload = undefined;
  }

  if (!response.ok) {
    const envelope = payload as ErrorEnvelope | undefined;
    throw new ApiError(
      response.status,
      envelope?.error?.code ?? 'UNKNOWN_ERROR',
      envelope?.error?.message ?? \`Request failed with status \${response.status}.\`,
      envelope?.error?.details ?? undefined,
      payload,
    );
  }

  return payload as T;
}
`,
  });

  // ---- params interfaces + client class ----
  const paramParts: string[] = [banner('packages/contracts/openapi.yaml')];
  paramParts.push(`import type {\n`);

  const referencedModels = new Set<string>();
  const collect = (node: TypeNode | undefined): void => {
    if (!node) return;
    if (node.t === 'ref') referencedModels.add(node.name);
    if (node.t === 'array') collect(node.items);
  };
  for (const operation of doc.operations) {
    operation.params.forEach((param) => collect(param.type));
    collect(operation.requestBody?.type);
    collect(operation.response ?? undefined);
  }

  for (const name of [...referencedModels].sort()) {
    paramParts.push(`  ${name},\n`);
  }
  paramParts.push(`} from '@dheergayush/contracts';\n`);
  paramParts.push(
    `import { type ClientOptions, type RequestOptions, performRequest } from './http';\n`,
  );

  for (const operation of doc.operations) {
    if (!operationNeedsParams(operation)) continue;

    paramParts.push(`\n`);
    paramParts.push(
      docComment(`Parameters for \`${operation.method.toUpperCase()} ${operation.path}\`.`),
    );
    paramParts.push(`export interface ${paramsInterfaceName(operation)} {\n`);

    for (const param of operation.params) {
      // The Idempotency-Key header is handled by RequestOptions, not by the caller
      // hand-setting a header — it applies uniformly to every retry-safe mutation.
      if (param.location === 'header' && param.name === 'Idempotency-Key') continue;
      paramParts.push(docComment(param.description, '  '));
      paramParts.push(
        `  ${camelCase(param.name)}${param.required ? '' : '?'}: ${tsType(param.type, doc)};\n`,
      );
    }

    if (operation.requestBody) {
      paramParts.push(
        `  body${operation.requestBody.required ? '' : '?'}: ${tsType(operation.requestBody.type, doc)};\n`,
      );
    }

    paramParts.push(`}\n`);
  }

  paramParts.push(`
/**
 * The only way either app talks to the API. Hand-written \`fetch\` calls against
 * these routes are not permitted (CLAUDE.md rule 7) — add the endpoint to
 * \`openapi.yaml\` and regenerate instead.
 */
export class DheergayushClient {
  constructor(private readonly options: ClientOptions) {}
`);

  for (const operation of doc.operations) {
    const needsParams = operationNeedsParams(operation);
    const returnType = operation.response ? tsType(operation.response, doc) : 'void';

    const summary = [
      `${operation.method.toUpperCase()} ${operation.path}`,
      operation.summary,
      operation.description,
      operation.authenticated ? undefined : 'No authentication required.',
    ]
      .filter(Boolean)
      .join('\n\n');

    paramParts.push('\n');
    paramParts.push(docComment(summary, '  '));

    const signature = needsParams
      ? `params: ${paramsInterfaceName(operation)}, options?: RequestOptions`
      : `options?: RequestOptions`;

    paramParts.push(`  ${operation.operationId}(${signature}): Promise<${returnType}> {\n`);
    paramParts.push(`    return performRequest<${returnType}>(this.options, {\n`);
    paramParts.push(`      method: '${operation.method}',\n`);
    paramParts.push(`      path: ${pathExpression(operation)},\n`);

    const queryParams = operation.params.filter((param) => param.location === 'query');
    if (queryParams.length > 0) {
      paramParts.push(`      query: {\n`);
      for (const param of queryParams) {
        paramParts.push(`        ${quoteKey(param.name)}: params.${camelCase(param.name)},\n`);
      }
      paramParts.push(`      },\n`);
    }

    const headerParams = operation.params.filter(
      (param) => param.location === 'header' && param.name !== 'Idempotency-Key',
    );
    if (headerParams.length > 0) {
      paramParts.push(`      headers: {\n`);
      for (const param of headerParams) {
        paramParts.push(
          `        ${JSON.stringify(param.name)}: String(params.${camelCase(param.name)}),\n`,
        );
      }
      paramParts.push(`      },\n`);
    }

    if (operation.requestBody) paramParts.push(`      body: params.body,\n`);
    paramParts.push(`      options,\n`);
    paramParts.push(`    });\n`);
    paramParts.push(`  }\n`);
  }

  paramParts.push(`}\n`);

  files.push({ path: 'packages/client-ts/src/api.ts', contents: paramParts.join('') });

  files.push({
    path: 'packages/client-ts/src/index.ts',
    contents: `${banner('packages/contracts/openapi.yaml')}
/**
 * \`@dheergayush/client-ts\` — the generated TypeScript client.
 *
 * Models, enums and shared constants are re-exported from \`@dheergayush/contracts\`
 * so there is exactly one definition of each in the TypeScript world.
 */
export * from '@dheergayush/contracts';
export * from './http';
export * from './api';
`,
  });

  files.push({
    path: 'packages/client-ts/package.json',
    contents: `${JSON.stringify(
      {
        name: '@dheergayush/client-ts',
        version: doc.version,
        private: true,
        description: 'GENERATED — do not edit. Run `pnpm generate:clients`.',
        main: './dist/index.js',
        types: './dist/index.d.ts',
        files: ['dist'],
        scripts: {
          build: 'tsc -p tsconfig.json',
          typecheck: 'tsc -p tsconfig.json --noEmit',
          lint: 'echo "@dheergayush/client-ts: generated, not linted"',
          test: 'echo "@dheergayush/client-ts: generated; covered by contracts tests"',
        },
        dependencies: { '@dheergayush/contracts': 'workspace:*' },
        devDependencies: { typescript: '5.7.3' },
      },
      null,
      2,
    )}\n`,
  });

  files.push({
    path: 'packages/client-ts/tsconfig.json',
    contents: `${JSON.stringify(
      {
        extends: '../../tsconfig.base.json',
        compilerOptions: {
          module: 'CommonJS',
          moduleResolution: 'Node',
          lib: ['ES2023', 'DOM'],
          outDir: 'dist',
          rootDir: 'src',
          tsBuildInfoFile: './dist/.tsbuildinfo',
        },
        include: ['src/**/*.ts'],
      },
      null,
      2,
    )}\n`,
  });

  files.push({
    path: 'packages/client-ts/README.md',
    contents: `# @dheergayush/client-ts

**Generated. Do not edit.**

Every file under \`src/\` is produced by \`pnpm generate:clients\` from
\`packages/contracts/openapi.yaml\`. CI regenerates and fails on a non-empty diff, so
a local edit here will not survive and will fail the build for everyone else.

To change the client, change the spec:

\`\`\`
packages/contracts/openapi.yaml   # edit
pnpm generate:clients             # regenerate TS + Dart together
\`\`\`

## Use

\`\`\`ts
import { DheergayushClient } from '@dheergayush/client-ts';

const api = new DheergayushClient({
  baseUrl: process.env.API_URL + '/v1',
  getAccessToken: () => session?.accessToken,
});

const health = await api.getHealth();
\`\`\`

Errors arrive as \`ApiError\` with a stable \`code\`. Switch on the code, never the
message.
`,
  });

  return files;
}

export function schemaByName(doc: Document, name: string): NamedSchema | undefined {
  return doc.schemas.find((schema) => schema.name === name);
}

export { resolveAlias, schemaKind };
