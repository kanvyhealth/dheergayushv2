/**
 * `pnpm test:dart` — runs the generated Dart client's test suite.
 *
 * That suite reads `packages/contracts/shared/uid-vectors.json`, the same fixture the
 * TypeScript suite reads. It is the only thing that proves the two `agoraUid`
 * implementations agree; a divergence is silent at runtime and presents as "the
 * other person never joined the call".
 *
 * Skips with a clear message rather than failing when the Dart SDK is absent — most
 * work in this repo is TypeScript, and a missing Flutter toolchain should not block
 * `pnpm test` on a laptop. CI installs Dart and runs it for real, so the guarantee
 * still holds where it matters.
 */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

const repoRoot = resolve(__dirname, '..');
const packageDir = join(repoRoot, 'packages', 'client-dart');

function hasDart(): boolean {
  const probe = spawnSync('dart', ['--version'], {
    stdio: 'ignore',
    shell: process.platform === 'win32',
  });
  return probe.status === 0;
}

function run(args: string[]): number {
  const result = spawnSync('dart', args, {
    cwd: packageDir,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  return result.status ?? 1;
}

function main(): void {
  if (!existsSync(join(packageDir, 'pubspec.yaml'))) {
    console.error('✖ packages/client-dart is missing. Run `pnpm generate:clients` first.');
    process.exit(1);
  }

  if (!hasDart()) {
    console.log(
      [
        'ℹ Dart SDK not found — skipping the Dart client tests.',
        '',
        '  These are the cross-language guard on `agoraUid`: they check the generated',
        '  Dart against packages/contracts/shared/uid-vectors.json, the same fixture the',
        '  TypeScript suite reads. CI runs them on every push, so a divergence is still',
        '  caught before it reaches an app.',
        '',
        '  To run them here, install the Dart SDK (https://dart.dev/get-dart) and',
        '  re-run `pnpm test:dart`.',
      ].join('\n'),
    );
    return;
  }

  console.log('\n▶ dart pub get\n');
  const fetched = run(['pub', 'get']);
  if (fetched !== 0) process.exit(fetched);

  console.log('\n▶ dart analyze\n');
  const analysed = run(['analyze']);
  if (analysed !== 0) process.exit(analysed);

  console.log('\n▶ dart test\n');
  process.exit(run(['test']));
}

main();
