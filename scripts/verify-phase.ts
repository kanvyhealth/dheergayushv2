/**
 * `pnpm verify:phase [NN]`
 *
 * Runs the Playwright spec that gates a phase. With no argument it reads the active
 * phase out of `build/PROGRESS.md`, so a fresh session can verify where it left off
 * without being told which phase it is on.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const repoRoot = resolve(__dirname, '..');

function activePhaseFromProgress(): string {
  const progressPath = join(repoRoot, 'build', 'PROGRESS.md');

  if (!existsSync(progressPath)) {
    throw new Error(`build/PROGRESS.md not found — pass a phase number instead.`);
  }

  const match = /\*\*Active phase:\*\*\s*(\d+)/.exec(readFileSync(progressPath, 'utf8'));
  if (!match?.[1]) {
    throw new Error(
      `Could not find "**Active phase:** N" in build/PROGRESS.md — pass a phase number instead.`,
    );
  }

  return match[1].padStart(2, '0');
}

function main(): void {
  const arg = process.argv[2];
  const phase = arg ? arg.padStart(2, '0') : activePhaseFromProgress();

  // Forward slashes deliberately: Playwright treats this argument as a regular
  // expression, and a Windows backslash from path.join() would escape the separator
  // and match nothing ("No tests found").
  const spec = `e2e/phase-${phase}.spec.ts`;

  if (!existsSync(join(repoRoot, spec))) {
    throw new Error(`No verification spec at ${spec}. Phase ${phase} has nothing to verify.`);
  }

  console.log(`\n▶ Verifying phase ${phase} — ${spec}\n`);

  const result = spawnSync('pnpm', ['exec', 'playwright', 'test', spec], {
    cwd: repoRoot,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });

  if (result.status !== 0) {
    console.error(
      `\n✖ Phase ${phase} verification FAILED. The phase is not done. ` +
        `Fix the cause — do not update build/PROGRESS.md.\n`,
    );
  } else {
    console.log(`\n✔ Phase ${phase} verification passed.\n`);
  }

  process.exit(result.status ?? 1);
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
