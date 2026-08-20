/**
 * Parses `packages/contracts/openapi.yaml` into a small intermediate representation
 * that the three emitters (TypeScript models, Zod, Dart) all read.
 *
 * The IR deliberately supports a narrow subset of OpenAPI 3.0: named object schemas,
 * named string enums, named primitive aliases, arrays, `$ref`, and free-form objects.
 * No `allOf`/`oneOf`/`anyOf`, no inline structured objects. That is a constraint on
 * the spec, not a limitation to work around — a contract that two generated clients
 * and a Zod validator must all agree on is not the place for schema polymorphism.
 * Anything outside the subset throws here, loudly, at generation time.
 */
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';

// ---------------------------------------------------------------- type nodes --

export type TypeNode =
  | { t: 'ref'; name: string }
  | { t: 'string'; format?: string; pattern?: string; minLength?: number; maxLength?: number }
  | { t: 'integer'; minimum?: number; maximum?: number; enum?: number[] }
  | { t: 'number'; minimum?: number; maximum?: number }
  | { t: 'boolean' }
  | { t: 'array'; items: TypeNode }
  | { t: 'freeform' };

export interface Property {
  name: string;
  type: TypeNode;
  required: boolean;
  nullable: boolean;
  description?: string;
}

export interface NamedEnum {
  kind: 'enum';
  name: string;
  description?: string;
  values: string[];
}

export interface NamedAlias {
  kind: 'alias';
  name: string;
  description?: string;
  type: TypeNode;
}

export interface NamedObject {
  kind: 'object';
  name: string;
  description?: string;
  properties: Property[];
  /** `additionalProperties: true` with no declared properties. */
  freeform: boolean;
}

export type NamedSchema = NamedEnum | NamedAlias | NamedObject;

// ---------------------------------------------------------------- operations --

export type ParamLocation = 'path' | 'query' | 'header';

export interface OperationParam {
  /** Wire name — `Idempotency-Key`, `consultationId`. */
  name: string;
  location: ParamLocation;
  required: boolean;
  type: TypeNode;
  description?: string;
}

export interface Operation {
  operationId: string;
  method: 'get' | 'post' | 'put' | 'patch' | 'delete';
  path: string;
  tag: string;
  summary?: string;
  description?: string;
  authenticated: boolean;
  params: OperationParam[];
  requestBody?: { type: TypeNode; required: boolean };
  /** null for 204-style responses. */
  response: TypeNode | null;
  successStatus: number;
}

// ------------------------------------------------------------ socket events --

export interface SocketEvent {
  name: string;
  constant: string;
  payload: string;
  direction: 'clientToServer' | 'serverToClient';
  description?: string;
  restEquivalent?: string;
}

export interface Document {
  title: string;
  version: string;
  schemas: NamedSchema[];
  /** Topologically ordered: a schema always appears after everything it references. */
  orderedSchemas: NamedSchema[];
  operations: Operation[];
  socketNamespace: string;
  socketEvents: SocketEvent[];
  sharedConstants: Record<string, string | number>;
}

// ------------------------------------------------------------------- parsing --

type Raw = Record<string, unknown>;

function asRecord(value: unknown, where: string): Raw {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(`Expected an object at ${where}, got ${JSON.stringify(value)}`);
  }
  return value as Raw;
}

function refName(ref: string, where: string): string {
  const prefix = '#/components/schemas/';
  if (!ref.startsWith(prefix)) {
    throw new Error(`Only local schema $refs are supported (${where}): ${ref}`);
  }
  return ref.slice(prefix.length);
}

function parseType(raw: Raw, where: string): TypeNode {
  if (typeof raw['$ref'] === 'string') {
    return { t: 'ref', name: refName(raw['$ref'], where) };
  }

  const type = raw['type'];

  if (type === 'string') {
    const node: TypeNode = { t: 'string' };
    if (typeof raw['format'] === 'string') node.format = raw['format'];
    if (typeof raw['pattern'] === 'string') node.pattern = raw['pattern'];
    if (typeof raw['minLength'] === 'number') node.minLength = raw['minLength'];
    if (typeof raw['maxLength'] === 'number') node.maxLength = raw['maxLength'];
    if (Array.isArray(raw['enum'])) {
      throw new Error(
        `Inline string enum at ${where}. Promote it to a named component so both ` +
          `clients get a real type instead of a bare string.`,
      );
    }
    return node;
  }

  if (type === 'integer') {
    const node: TypeNode = { t: 'integer' };
    if (typeof raw['minimum'] === 'number') node.minimum = raw['minimum'];
    if (typeof raw['maximum'] === 'number') node.maximum = raw['maximum'];
    if (Array.isArray(raw['enum'])) node.enum = raw['enum'] as number[];
    return node;
  }

  if (type === 'number') {
    const node: TypeNode = { t: 'number' };
    if (typeof raw['minimum'] === 'number') node.minimum = raw['minimum'];
    if (typeof raw['maximum'] === 'number') node.maximum = raw['maximum'];
    return node;
  }

  if (type === 'boolean') return { t: 'boolean' };

  if (type === 'array') {
    const items = raw['items'];
    if (items === undefined) throw new Error(`Array without items at ${where}`);
    return { t: 'array', items: parseType(asRecord(items, `${where}.items`), `${where}.items`) };
  }

  if (type === 'object') {
    if (raw['additionalProperties'] === true) return { t: 'freeform' };
    throw new Error(
      `Inline object at ${where}. Promote it to a named component — anonymous ` +
        `objects cannot be given a stable name in Dart.`,
    );
  }

  throw new Error(`Unsupported schema at ${where}: ${JSON.stringify(raw)}`);
}

function parseNamedSchema(name: string, raw: Raw): NamedSchema {
  const description = typeof raw['description'] === 'string' ? raw['description'] : undefined;

  if (Array.isArray(raw['enum']) && raw['type'] === 'string') {
    return { kind: 'enum', name, description, values: raw['enum'] as string[] };
  }

  if (raw['type'] === 'object' && raw['properties'] !== undefined) {
    const properties = asRecord(raw['properties'], `${name}.properties`);
    const required = new Set((raw['required'] as string[] | undefined) ?? []);

    return {
      kind: 'object',
      name,
      description,
      freeform: false,
      properties: Object.entries(properties).map(([propName, propRaw]) => {
        const propWhere = `${name}.${propName}`;
        const record = asRecord(propRaw, propWhere);
        const prop: Property = {
          name: propName,
          type: parseType(record, propWhere),
          required: required.has(propName),
          nullable: record['nullable'] === true,
        };
        if (typeof record['description'] === 'string') prop.description = record['description'];
        return prop;
      }),
    };
  }

  if (raw['type'] === 'object') {
    return { kind: 'object', name, description, properties: [], freeform: true };
  }

  // Primitive alias — ObjectId, Paise.
  return { kind: 'alias', name, description, type: parseType(raw, name) };
}

/**
 * Orders schemas so a definition always follows everything it references. Zod
 * schemas are `const` bindings evaluated at module load, so a forward reference is a
 * runtime TDZ crash rather than a type error.
 */
function topologicallyOrder(schemas: NamedSchema[]): NamedSchema[] {
  const byName = new Map(schemas.map((schema) => [schema.name, schema]));
  const ordered: NamedSchema[] = [];
  const state = new Map<string, 'visiting' | 'done'>();

  const dependencies = (schema: NamedSchema): string[] => {
    const found: string[] = [];
    const walk = (node: TypeNode): void => {
      if (node.t === 'ref') found.push(node.name);
      else if (node.t === 'array') walk(node.items);
    };
    if (schema.kind === 'object') schema.properties.forEach((property) => walk(property.type));
    if (schema.kind === 'alias') walk(schema.type);
    return found;
  };

  const visit = (name: string, trail: string[]): void => {
    const current = state.get(name);
    if (current === 'done') return;
    if (current === 'visiting') {
      throw new Error(
        `Circular schema reference: ${[...trail, name].join(' -> ')}. Break the cycle ` +
          `in openapi.yaml — the generated Zod bindings cannot be evaluated otherwise.`,
      );
    }

    const schema = byName.get(name);
    if (!schema) throw new Error(`Unresolved $ref: ${name}`);

    state.set(name, 'visiting');
    for (const dependency of dependencies(schema)) visit(dependency, [...trail, name]);
    state.set(name, 'done');
    ordered.push(schema);
  };

  for (const schema of schemas) visit(schema.name, []);
  return ordered;
}

function parseParameter(raw: Raw, where: string, componentParams: Map<string, Raw>): OperationParam {
  let resolved = raw;

  if (typeof raw['$ref'] === 'string') {
    const prefix = '#/components/parameters/';
    const ref = raw['$ref'];
    if (!ref.startsWith(prefix)) throw new Error(`Unsupported parameter $ref at ${where}: ${ref}`);
    const found = componentParams.get(ref.slice(prefix.length));
    if (!found) throw new Error(`Unresolved parameter $ref at ${where}: ${ref}`);
    resolved = found;
  }

  const location = resolved['in'];
  if (location !== 'path' && location !== 'query' && location !== 'header') {
    throw new Error(`Unsupported parameter location at ${where}: ${String(location)}`);
  }

  const name = resolved['name'];
  if (typeof name !== 'string') throw new Error(`Parameter without a name at ${where}`);

  const param: OperationParam = {
    name,
    location,
    // A path parameter is always required, whatever the YAML says.
    required: location === 'path' ? true : resolved['required'] === true,
    type: parseType(asRecord(resolved['schema'], `${where}.schema`), `${where}.schema`),
  };
  if (typeof resolved['description'] === 'string') param.description = resolved['description'];
  return param;
}

const METHODS = ['get', 'post', 'put', 'patch', 'delete'] as const;

export function loadDocument(specPath: string): Document {
  const root = asRecord(parse(readFileSync(specPath, 'utf8')), 'root');
  const components = asRecord(root['components'], 'components');
  const rawSchemas = asRecord(components['schemas'], 'components.schemas');

  const schemas = Object.entries(rawSchemas).map(([name, raw]) =>
    parseNamedSchema(name, asRecord(raw, `components.schemas.${name}`)),
  );

  const knownSchemas = new Set(schemas.map((schema) => schema.name));
  const assertResolvable = (node: TypeNode, where: string): void => {
    if (node.t === 'ref' && !knownSchemas.has(node.name)) {
      throw new Error(`Unresolved $ref at ${where}: ${node.name}`);
    }
    if (node.t === 'array') assertResolvable(node.items, where);
  };

  for (const schema of schemas) {
    if (schema.kind === 'object') {
      for (const property of schema.properties) {
        assertResolvable(property.type, `${schema.name}.${property.name}`);
      }
    }
    if (schema.kind === 'alias') assertResolvable(schema.type, schema.name);
  }

  const componentParams = new Map<string, Raw>(
    Object.entries(asRecord(components['parameters'] ?? {}, 'components.parameters')).map(
      ([name, raw]) => [name, asRecord(raw, `components.parameters.${name}`)],
    ),
  );

  const paths = asRecord(root['paths'], 'paths');
  const operations: Operation[] = [];
  const seenOperationIds = new Set<string>();

  for (const [path, rawItem] of Object.entries(paths)) {
    const item = asRecord(rawItem, `paths.${path}`);

    for (const method of METHODS) {
      const rawOperation = item[method];
      if (rawOperation === undefined) continue;

      const where = `paths.${path}.${method}`;
      const operation = asRecord(rawOperation, where);

      const operationId = operation['operationId'];
      if (typeof operationId !== 'string') {
        throw new Error(`Missing operationId at ${where} — it names the generated method.`);
      }
      if (seenOperationIds.has(operationId)) {
        throw new Error(`Duplicate operationId "${operationId}" at ${where}`);
      }
      seenOperationIds.add(operationId);

      const params = ((operation['parameters'] as unknown[] | undefined) ?? []).map(
        (raw, index) => parseParameter(asRecord(raw, `${where}.parameters[${index}]`), `${where}.parameters[${index}]`, componentParams),
      );

      // Every `{placeholder}` in the path must have a declared parameter, or the
      // generated client would build a URL with a literal brace in it.
      for (const placeholder of path.matchAll(/\{([^}]+)\}/g)) {
        const declared = params.some(
          (param) => param.location === 'path' && param.name === placeholder[1],
        );
        if (!declared) {
          throw new Error(`Path parameter {${placeholder[1]}} is not declared at ${where}`);
        }
      }

      let requestBody: Operation['requestBody'];
      const rawBody = operation['requestBody'];
      if (rawBody !== undefined) {
        const body = asRecord(rawBody, `${where}.requestBody`);
        const content = asRecord(body['content'], `${where}.requestBody.content`);
        const json = asRecord(content['application/json'], `${where}.requestBody.content`);
        requestBody = {
          type: parseType(asRecord(json['schema'], `${where}.requestBody.schema`), `${where}.requestBody.schema`),
          required: body['required'] === true,
        };
        assertResolvable(requestBody.type, `${where}.requestBody`);
      }

      const responses = asRecord(operation['responses'], `${where}.responses`);
      const successStatusKey = Object.keys(responses)
        .filter((status) => /^2\d\d$/.test(status))
        .sort()[0];
      if (!successStatusKey) throw new Error(`No 2xx response declared at ${where}`);

      const success = asRecord(responses[successStatusKey], `${where}.responses.${successStatusKey}`);
      let response: TypeNode | null = null;
      if (success['content'] !== undefined) {
        const content = asRecord(success['content'], `${where}.responses.${successStatusKey}.content`);
        const json = asRecord(content['application/json'], `${where}.responses.${successStatusKey}.content`);
        response = parseType(
          asRecord(json['schema'], `${where}.responses.${successStatusKey}.schema`),
          `${where}.responses.${successStatusKey}.schema`,
        );
        assertResolvable(response, `${where}.responses.${successStatusKey}`);
      }

      const tags = (operation['tags'] as string[] | undefined) ?? [];

      operations.push({
        operationId,
        method,
        path,
        tag: tags[0] ?? 'default',
        summary: typeof operation['summary'] === 'string' ? operation['summary'] : undefined,
        description:
          typeof operation['description'] === 'string' ? operation['description'] : undefined,
        // `security: []` on an operation opts out of the global bearer requirement.
        authenticated: !Array.isArray(operation['security']) || operation['security'].length > 0,
        params,
        requestBody,
        response,
        successStatus: Number(successStatusKey),
      });
    }
  }

  const socketEvents: SocketEvent[] = [];
  const rawEvents = asRecord(root['x-socket-events'] ?? {}, 'x-socket-events');
  for (const direction of ['clientToServer', 'serverToClient'] as const) {
    for (const raw of (rawEvents[direction] as unknown[] | undefined) ?? []) {
      const event = asRecord(raw, `x-socket-events.${direction}`);
      const payload = String(event['payload']);
      if (!knownSchemas.has(payload)) {
        throw new Error(`Socket event ${String(event['name'])} references unknown payload ${payload}`);
      }
      socketEvents.push({
        name: String(event['name']),
        constant: String(event['constant']),
        payload,
        direction,
        description: typeof event['description'] === 'string' ? event['description'] : undefined,
        restEquivalent:
          typeof event['restEquivalent'] === 'string' ? event['restEquivalent'] : undefined,
      });
    }
  }

  const info = asRecord(root['info'], 'info');

  return {
    title: String(info['title']),
    version: String(info['version']),
    schemas,
    orderedSchemas: topologicallyOrder(schemas),
    operations,
    socketNamespace: String(root['x-socket-namespace'] ?? '/rt'),
    socketEvents,
    sharedConstants: asRecord(root['x-shared-constants'] ?? {}, 'x-shared-constants') as Record<
      string,
      string | number
    >,
  };
}

// ------------------------------------------------------------------- naming --

export function pascalCase(value: string): string {
  return value
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');
}

export function camelCase(value: string): string {
  const pascal = pascalCase(value);
  return pascal.charAt(0).toLowerCase() + pascal.slice(1);
}

/**
 * Turns a wire value into an identifier. `payment.captured` -> `paymentCaptured`,
 * `awaiting_payment` -> `awaitingPayment`. A value starting with a digit gets a `v`
 * prefix, since neither language accepts a leading digit in an identifier.
 */
export function enumMemberName(value: string): string {
  const name = camelCase(value);
  return /^[0-9]/.test(name) ? `v${name}` : name;
}

/** Resolves a chain of aliases down to the underlying primitive. */
export function resolveAlias(node: TypeNode, schemas: NamedSchema[]): TypeNode {
  if (node.t !== 'ref') return node;
  const target = schemas.find((schema) => schema.name === node.name);
  if (target?.kind === 'alias') return resolveAlias(target.type, schemas);
  return node;
}

export function schemaKind(name: string, schemas: NamedSchema[]): NamedSchema['kind'] | undefined {
  return schemas.find((schema) => schema.name === name)?.kind;
}
