/**
 * `pnpm generate:clients` — OpenAPI → TypeScript + Dart + Zod.
 *
 * `packages/contracts/openapi.yaml` is the single source of truth (spec P5).
 * `packages/client-ts`, `packages/client-dart` and `packages/contracts/src/generated`
 * are build artifacts: never edit them, and never hand-write an API call in either
 * app (CLAUDE.md rule 7).
 *
 * CI regenerates and fails if `git diff` is non-empty. That check is the mechanism
 * that prevents the cross-platform drift v1 could only detect after the fact
 * (spec 6.2) — without it, everything else here is decoration.
 *
 * Output is a pure function of the spec: same input, byte-identical output, no
 * timestamps and no generator version stamped into a file. Anything else would make
 * the CI diff check fire on unrelated commits and train everyone to ignore it.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

import { emitDartClient } from './lib/emit-dart';
import {
  type GeneratedFile,
  emitGeneratedIndex,
  emitModels,
  emitSharedConstants,
  emitTsClient,
  emitZodSchemas,
} from './lib/emit-typescript';
import { loadDocument } from './lib/openapi-ir';

const repoRoot = resolve(__dirname, '..');
const specPath = join(repoRoot, 'packages', 'contracts', 'openapi.yaml');

/**
 * Wiped before every run so a schema deleted from the spec cannot leave a stale
 * model behind — the kind of thing that compiles locally and fails in CI.
 */
const GENERATED_DIRECTORIES = [
  'packages/contracts/src/generated',
  'packages/client-ts/src',
  'packages/client-dart/lib',
  'packages/client-dart/test',
];

function clean(): void {
  for (const directory of GENERATED_DIRECTORIES) {
    rmSync(join(repoRoot, directory), { recursive: true, force: true });
  }
}

function write(file: GeneratedFile): boolean {
  const absolute = join(repoRoot, file.path);
  mkdirSync(dirname(absolute), { recursive: true });

  const previous = existsSync(absolute) ? readFileSync(absolute, 'utf8') : null;
  if (previous === file.contents) return false;

  // Always LF. .gitattributes normalises the repository to LF, and a CRLF write
  // here would show up as a diff on Linux CI but not on the Windows machine that
  // produced it.
  writeFileSync(absolute, file.contents, { encoding: 'utf8' });
  return true;
}

function countFiles(directory: string): number {
  const absolute = join(repoRoot, directory);
  if (!existsSync(absolute)) return 0;
  return readdirSync(absolute, { recursive: true, withFileTypes: true }).filter((entry) =>
    entry.isFile(),
  ).length;
}

function main(): void {
  if (!existsSync(specPath)) {
    console.error(
      '✖ packages/contracts/openapi.yaml is missing.\n' +
        '  It is the source of truth — there is nothing to generate without it.',
    );
    process.exit(1);
  }

  const document = loadDocument(specPath);

  const files: GeneratedFile[] = [
    emitModels(document),
    emitZodSchemas(document),
    emitSharedConstants(document),
    emitGeneratedIndex(),
    ...emitTsClient(document),
    ...emitDartClient(document),
  ];

  clean();

  let changed = 0;
  for (const file of files) {
    if (write(file)) changed += 1;
  }

  const enums = document.schemas.filter((schema) => schema.kind === 'enum').length;

  console.log(
    [
      `✔ Generated from packages/contracts/openapi.yaml`,
      ``,
      `  ${document.schemas.length} schemas (${enums} enums)`,
      `  ${document.operations.length} operations`,
      `  ${document.socketEvents.length} socket events`,
      ``,
      `  packages/contracts/src/generated  ${countFiles('packages/contracts/src/generated')} files  (models, Zod DTO schemas)`,
      `  packages/client-ts                ${countFiles('packages/client-ts/src')} files  (TypeScript client)`,
      `  packages/client-dart              ${countFiles('packages/client-dart/lib') + countFiles('packages/client-dart/test')} files  (Dart client + tests)`,
      ``,
      changed === 0
        ? `  Nothing changed — the generated code already matched the spec.`
        : `  ${changed} file${changed === 1 ? '' : 's'} written.`,
    ].join('\n'),
  );
}

try {
  main();
} catch (error) {
  console.error(
    `✖ Client generation failed.\n\n  ${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exit(1);
}
