/**
 * `pnpm generate:tokens` — tokens.json → CSS custom properties, TypeScript, Dart.
 *
 * `packages/tokens/tokens.json` is the single source. Everything under
 * `packages/tokens/generated/` and `packages/tokens/src/generated/` is a build
 * artifact — never edit them, and never write a raw hex in a component
 * (CLAUDE.md conventions). Phase 1 mirrored the palette by hand in `globals.css` and
 * in the token package; this is what stops those two drifting.
 *
 * Like `generate:clients`, the output is a pure function of the input: same JSON in,
 * byte-identical files out, so the CI diff check means something.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

import { SCALE_STOPS, anchorStop, buildScale, contrastRatio } from '../packages/tokens/src/color';

const repoRoot = resolve(__dirname, '..');
const tokensPath = join(repoRoot, 'packages', 'tokens', 'tokens.json');

interface TokensSource {
  palette: Record<string, { hex: string; use: string }>;
  semantic: Record<string, string>;
  semanticDark: Record<string, string>;
  shadowDark: Record<string, string>;
  typography: {
    family: Record<string, string>;
    displayMinimumPx: number;
    size: Record<string, number>;
    lineHeight: Record<string, number>;
    weight: Record<string, number>;
    tracking: Record<string, string>;
  };
  spacing: Record<string, number>;
  radius: Record<string, number>;
  shadow: Record<string, string>;
  motion: { duration: Record<string, string>; easing: Record<string, string> };
  zIndex: Record<string, number>;
}

/**
 * Drops documentation keys from the source before anything resolves it.
 *
 * **Any `$`-prefixed key**, not just `$comment`. A single paragraph at the top of a
 * block gets skimmed; a note sitting immediately above the three tokens it explains
 * gets read. `$` is a safe marker because no design token is named with one — and the
 * alternative, which this file used first, is that `$comment-ink-on-fill` reaches the
 * resolver and is reported as an unknown palette colour.
 */
function stripComments<T>(value: T): T {
  if (Array.isArray(value)) return value.map(stripComments) as T;
  if (typeof value === 'object' && value !== null) {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .filter(([key]) => !key.startsWith('$'))
        .map(([key, entry]) => [key, stripComments(entry)]),
    ) as T;
  }
  return value;
}

/** `saffron.500` -> the hex at that stop. A literal `#RRGGBB` passes through. */
function resolveSemantic(reference: string, scales: Record<string, Record<number, string>>): string {
  if (reference.startsWith('#')) return reference.toLowerCase();

  const [name, stop] = reference.split('.');
  const scale = scales[name ?? ''];
  if (!scale) throw new Error(`Semantic token references unknown palette colour: ${reference}`);

  const hex = scale[Number(stop)];
  if (!hex) throw new Error(`Semantic token references unknown stop: ${reference}`);
  return hex;
}

function cssVariableName(prefix: string, name: string): string {
  return `--dg-${prefix ? `${prefix}-` : ''}${name}`;
}

function banner(comment: string): string {
  return `${comment} GENERATED FILE — DO NOT EDIT.
${comment}
${comment} Produced by \`pnpm generate:tokens\` from packages/tokens/tokens.json.
${comment} Edit the JSON and regenerate. CI regenerates and fails if this file changes.
`;
}

function write(relativePath: string, contents: string): boolean {
  const absolute = join(repoRoot, relativePath);
  mkdirSync(dirname(absolute), { recursive: true });

  if (existsSync(absolute) && readFileSync(absolute, 'utf8') === contents) return false;
  writeFileSync(absolute, contents, 'utf8');
  return true;
}

function dartIdentifier(name: string): string {
  const camel = name
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
    .map((part, index) => (index === 0 ? part : part.charAt(0).toUpperCase() + part.slice(1)))
    .join('');
  return /^[0-9]/.test(camel) ? `s${camel}` : camel;
}

function main(): void {
  const source = stripComments(JSON.parse(readFileSync(tokensPath, 'utf8')) as TokensSource);

  const scales: Record<string, Record<number, string>> = {};
  for (const [name, entry] of Object.entries(source.palette)) {
    scales[name] = buildScale(entry.hex);
  }

  const semantic: Record<string, string> = {};
  for (const [name, reference] of Object.entries(source.semantic)) {
    semantic[name] = resolveSemantic(reference, scales);
  }

  /*
    The dark theme, resolved the same way.

    **The two sets must carry the same keys.** A token added to one and forgotten in the
    other would silently fall back to the light value — which on a near-black surface is
    usually white-on-white. Caught here rather than in a screenshot.
  */
  const semanticDark: Record<string, string> = {};
  for (const [name, reference] of Object.entries(source.semanticDark)) {
    semanticDark[name] = resolveSemantic(reference, scales);
  }

  const lightKeys = Object.keys(semantic).sort();
  const darkKeys = Object.keys(semanticDark).sort();

  if (lightKeys.join() !== darkKeys.join()) {
    const missingDark = lightKeys.filter((key) => !darkKeys.includes(key));
    const missingLight = darkKeys.filter((key) => !lightKeys.includes(key));

    throw new Error(
      'semantic and semanticDark must define the same tokens.\n' +
        (missingDark.length ? `  missing from semanticDark: ${missingDark.join(', ')}\n` : '') +
        (missingLight.length ? `  missing from semantic: ${missingLight.join(', ')}\n` : ''),
    );
  }

  // ---- resolved token set, consumed by tailwind.config.ts and the tests ----------
  const resolved = {
    palette: Object.fromEntries(
      Object.entries(source.palette).map(([name, entry]) => [
        name,
        { base: entry.hex.toLowerCase(), use: entry.use, anchor: anchorStop(entry.hex), scale: scales[name] },
      ]),
    ),
    semantic,
    semanticDark,
    typography: source.typography,
    spacing: source.spacing,
    radius: source.radius,
    shadow: source.shadow,
    shadowDark: source.shadowDark,
    motion: source.motion,
    zIndex: source.zIndex,
  };

  let changed = 0;

  changed += write(
    'packages/tokens/generated/tokens.json',
    `${JSON.stringify({ $generated: 'pnpm generate:tokens — do not edit', ...resolved }, null, 2)}\n`,
  )
    ? 1
    : 0;

  // ---- CSS custom properties ----------------------------------------------------
  const css: string[] = [banner('/*').replace('/*', '/*').trimEnd() + '\n*/\n', '\n:root {\n'];

  css.push(`  /* Base palette — spec Section 7. */\n`);
  for (const [name, entry] of Object.entries(source.palette)) {
    css.push(`  ${cssVariableName('', name)}: ${entry.hex.toLowerCase()}; /* ${entry.use} */\n`);
  }

  css.push(`\n  /* 50–900 scales, generated in OKLab so the steps look even. */\n`);
  for (const [name, scale] of Object.entries(scales)) {
    for (const stop of SCALE_STOPS) {
      css.push(`  ${cssVariableName('', `${name}-${stop}`)}: ${scale[stop]};\n`);
    }
  }

  css.push(`\n  /* Semantic tokens. Components use these, never a scale stop. */\n`);
  for (const [name, hex] of Object.entries(semantic)) {
    css.push(`  ${cssVariableName('', name)}: ${hex};\n`);
  }

  css.push(`\n  /* Type. Display is never set below ${source.typography.displayMinimumPx}px. */\n`);
  css.push(
    `  --dg-font-display: '${source.typography.family['display']}', Georgia, 'Times New Roman', serif;\n`,
  );
  css.push(
    `  --dg-font-body: '${source.typography.family['body']}', system-ui, -apple-system, 'Segoe UI', sans-serif;\n`,
  );
  css.push(`  --dg-font-devanagari: '${source.typography.family['devanagari']}', serif;\n`);
  css.push(`  --dg-font-malayalam: '${source.typography.family['malayalam']}', sans-serif;\n`);
  css.push(`  --dg-font-mono: ${source.typography.family['mono']};\n`);

  for (const [name, size] of Object.entries(source.typography.size)) {
    css.push(`  --dg-text-${name}: ${size / 16}rem;\n`);
  }
  for (const [name, value] of Object.entries(source.typography.lineHeight)) {
    css.push(`  --dg-leading-${name}: ${value};\n`);
  }
  for (const [name, value] of Object.entries(source.typography.weight)) {
    css.push(`  --dg-weight-${name}: ${value};\n`);
  }
  for (const [name, value] of Object.entries(source.typography.tracking)) {
    css.push(`  --dg-tracking-${name}: ${value};\n`);
  }

  css.push(`\n  /* Spacing — 4px grid. --dg-space-touch is the 44px minimum target. */\n`);
  for (const [name, value] of Object.entries(source.spacing)) {
    css.push(`  --dg-space-${name}: ${value}px;\n`);
  }
  for (const [name, value] of Object.entries(source.radius)) {
    css.push(`  --dg-radius-${name}: ${value}px;\n`);
  }
  for (const [name, value] of Object.entries(source.shadow)) {
    css.push(`  --dg-shadow-${name}: ${value};\n`);
  }
  for (const [name, value] of Object.entries(source.motion.duration)) {
    css.push(`  --dg-duration-${name}: ${value};\n`);
  }
  for (const [name, value] of Object.entries(source.motion.easing)) {
    css.push(`  --dg-easing-${name}: ${value};\n`);
  }
  for (const [name, value] of Object.entries(source.zIndex)) {
    css.push(`  --dg-z-${name}: ${value};\n`);
  }

  css.push(`}\n`);

  /*
    The dark theme, as an attribute selector on the root element.

    `[data-theme='dark']` rather than a `prefers-color-scheme` media query, because the
    app sets the attribute itself — the theme is a product decision here, not the
    operating system's. A media query would also make the value unreadable to anything
    that needs to know the current theme in JavaScript.

    Only the tokens that differ are re-declared; everything else cascades from `:root`,
    so the dark block stays small and a light-only token is visible by its absence.
  */
  css.push(`\n[data-theme='dark'] {\n`);
  css.push(`  color-scheme: dark;\n\n`);

  for (const [name, hex] of Object.entries(semanticDark)) {
    if (semantic[name] !== hex) css.push(`  ${cssVariableName('', name)}: ${hex};\n`);
  }

  css.push(`\n  /* A drop shadow is invisible on near-black; depth is a glow and a hairline. */\n`);
  for (const [name, value] of Object.entries(source.shadowDark)) {
    css.push(`  --dg-shadow-${name}: ${value};\n`);
  }

  css.push(`}\n`);

  changed += write('packages/tokens/generated/tokens.css', css.join('')) ? 1 : 0;

  // ---- TypeScript ---------------------------------------------------------------
  const ts: string[] = [
    `/* eslint-disable */\n`,
    banner('//'),
    `\n`,
    `export const palette = ${JSON.stringify(
      Object.fromEntries(Object.entries(source.palette).map(([name, entry]) => [name, entry.hex.toLowerCase()])),
      null,
      2,
    )} as const;\n\n`,
    `export const scales = ${JSON.stringify(scales, null, 2)} as const;\n\n`,
    `export const semantic = ${JSON.stringify(semantic, null, 2)} as const;\n\n`,
    `export const semanticDark = ${JSON.stringify(semanticDark, null, 2)} as const;\n\n`,
    `export const typography = ${JSON.stringify(source.typography, null, 2)} as const;\n\n`,
    `export const spacing = ${JSON.stringify(source.spacing, null, 2)} as const;\n\n`,
    `export const radius = ${JSON.stringify(source.radius, null, 2)} as const;\n\n`,
    `export const shadow = ${JSON.stringify(source.shadow, null, 2)} as const;\n\n`,
    `export const shadowDark = ${JSON.stringify(source.shadowDark, null, 2)} as const;

`,
    `export const motion = ${JSON.stringify(source.motion, null, 2)} as const;\n\n`,
    `export const zIndex = ${JSON.stringify(source.zIndex, null, 2)} as const;\n\n`,
  ];

  // Tailwind reads colours as `var(--dg-*)` rather than literal hexes so a runtime
  // theme swap stays possible and so there is exactly one place a hex is written.
  const tailwindColors: Record<string, string | Record<string, string>> = {};
  for (const name of Object.keys(source.palette)) {
    const entry: Record<string, string> = { DEFAULT: `var(--dg-${name})` };
    for (const stop of SCALE_STOPS) entry[String(stop)] = `var(--dg-${name}-${stop})`;
    tailwindColors[`dg-${name}`] = entry;
  }
  for (const name of Object.keys(semantic)) {
    tailwindColors[`dg-${name}`] = `var(--dg-${name})`;
  }

  ts.push(
    `/** Colour map for tailwind.config.ts. Values are CSS variables, not hexes. */\n`,
    `export const tailwindColors = ${JSON.stringify(tailwindColors, null, 2)} as const;\n`,
  );

  changed += write('packages/tokens/src/generated/tokens.ts', ts.join('')) ? 1 : 0;

  // ---- Dart ThemeData extension -------------------------------------------------
  const dart: string[] = [banner('//'), `\nimport 'package:flutter/material.dart';\n\n`];

  dart.push(`/// Raw palette values. Prefer [DheergayushColors] from the theme extension.\n`);
  dart.push(`abstract final class DgPalette {\n`);
  for (const [name, scale] of Object.entries(scales)) {
    const base = source.palette[name]!.hex.toLowerCase().replace('#', '');
    dart.push(`  static const Color ${dartIdentifier(name)} = Color(0xFF${base.toUpperCase()});\n`);
    for (const stop of SCALE_STOPS) {
      dart.push(
        `  static const Color ${dartIdentifier(name)}${stop} = Color(0xFF${scale[stop]!.replace('#', '').toUpperCase()});\n`,
      );
    }
  }
  dart.push(`}\n\n`);

  const semanticNames = Object.keys(semantic);

  dart.push(`/// Semantic colours, mirroring the CSS custom properties the web app uses.\n`);
  dart.push(`///\n/// Registered as a [ThemeExtension] so a widget reads\n`);
  dart.push(`/// \`Theme.of(context).extension<DheergayushColors>()!.primary\` and never a\n`);
  dart.push(`/// literal — the same rule the web side follows.\n`);
  dart.push(`@immutable\nclass DheergayushColors extends ThemeExtension<DheergayushColors> {\n`);
  dart.push(`  const DheergayushColors({\n`);
  for (const name of semanticNames) dart.push(`    required this.${dartIdentifier(name)},\n`);
  dart.push(`  });\n\n`);
  dart.push(`  static const DheergayushColors light = DheergayushColors(\n`);
  for (const name of semanticNames) {
    dart.push(
      `    ${dartIdentifier(name)}: Color(0xFF${semantic[name]!.replace('#', '').toUpperCase()}),\n`,
    );
  }
  dart.push(`  );\n\n`);
  for (const name of semanticNames) dart.push(`  final Color ${dartIdentifier(name)};\n`);

  dart.push(`\n  @override\n  DheergayushColors copyWith({\n`);
  for (const name of semanticNames) dart.push(`    Color? ${dartIdentifier(name)},\n`);
  dart.push(`  }) =>\n      DheergayushColors(\n`);
  for (const name of semanticNames) {
    dart.push(`        ${dartIdentifier(name)}: ${dartIdentifier(name)} ?? this.${dartIdentifier(name)},\n`);
  }
  dart.push(`      );\n\n`);

  dart.push(`  @override\n  DheergayushColors lerp(ThemeExtension<DheergayushColors>? other, double t) {\n`);
  dart.push(`    if (other is! DheergayushColors) return this;\n`);
  dart.push(`    return DheergayushColors(\n`);
  for (const name of semanticNames) {
    const id = dartIdentifier(name);
    dart.push(`      ${id}: Color.lerp(${id}, other.${id}, t)!,\n`);
  }
  dart.push(`    );\n  }\n}\n\n`);

  dart.push(`/// Spacing scale, in logical pixels. [touch] is the 44px minimum target.\n`);
  dart.push(`abstract final class DgSpacing {\n`);
  for (const [name, value] of Object.entries(source.spacing)) {
    dart.push(`  static const double ${dartIdentifier(`s-${name}`)} = ${value.toFixed(1)};\n`);
  }
  dart.push(`}\n\n`);

  dart.push(`abstract final class DgRadius {\n`);
  for (const [name, value] of Object.entries(source.radius)) {
    dart.push(`  static const double ${dartIdentifier(name)} = ${value.toFixed(1)};\n`);
  }
  dart.push(`}\n\n`);

  dart.push(`abstract final class DgType {\n`);
  dart.push(`  static const String display = '${source.typography.family['display']}';\n`);
  dart.push(`  static const String body = '${source.typography.family['body']}';\n`);
  dart.push(`  static const String devanagari = '${source.typography.family['devanagari']}';\n`);
  dart.push(`  static const String malayalam = '${source.typography.family['malayalam']}';\n\n`);
  dart.push(`  /// The display face is never set below this size (spec Section 7).\n`);
  dart.push(`  static const double displayMinimum = ${source.typography.displayMinimumPx.toFixed(1)};\n\n`);
  for (const [name, size] of Object.entries(source.typography.size)) {
    dart.push(`  static const double ${dartIdentifier(`size-${name}`)} = ${size.toFixed(1)};\n`);
  }
  dart.push(`}\n\n`);

  dart.push(`/// Base theme for the Flutter app. Registers [DheergayushColors].\n`);
  dart.push(`ThemeData dheergayushTheme() {\n`);
  dart.push(`  const DheergayushColors colors = DheergayushColors.light;\n\n`);
  dart.push(`  return ThemeData(\n`);
  dart.push(`    useMaterial3: true,\n`);
  dart.push(`    fontFamily: DgType.body,\n`);
  dart.push(`    scaffoldBackgroundColor: colors.surface,\n`);
  dart.push(`    colorScheme: ColorScheme.fromSeed(\n`);
  dart.push(`      seedColor: DgPalette.saffron,\n`);
  dart.push(`      primary: colors.primary,\n`);
  dart.push(`      onPrimary: colors.textOnPrimary,\n`);
  dart.push(`      secondary: colors.secondary,\n`);
  dart.push(`      onSecondary: colors.textOnSecondary,\n`);
  dart.push(`      error: colors.danger,\n`);
  dart.push(`      surface: colors.surface,\n`);
  dart.push(`      onSurface: colors.text,\n`);
  dart.push(`    ),\n`);
  dart.push(`    extensions: const <ThemeExtension<dynamic>>[colors],\n`);
  dart.push(`  );\n}\n`);

  changed += write('packages/tokens/generated/tokens.dart', dart.join('')) ? 1 : 0;

  // ---- report -------------------------------------------------------------------
  const pairs: Array<[string, string, string, number]> = [
    ['text on surface', semantic['text']!, semantic['surface']!, 4.5],
    ['text-muted on surface', semantic['text-muted']!, semantic['surface']!, 4.5],
    ['text-link on surface', semantic['text-link']!, semantic['surface']!, 4.5],
    ['text-on-primary on primary', semantic['text-on-primary']!, semantic['primary']!, 4.5],
    ['text-on-primary on primary-hover', semantic['text-on-primary']!, semantic['primary-hover']!, 4.5],
    ['text-on-secondary on secondary', semantic['text-on-secondary']!, semantic['secondary']!, 4.5],
    ['text-on-secondary on danger', semantic['text-on-secondary']!, semantic['danger']!, 4.5],
    ['border-strong on surface', semantic['border-strong']!, semantic['surface']!, 3],
    ['border-focus on surface', semantic['border-focus']!, semantic['surface']!, 3],
  ];

  const report = pairs.map(([label, fg, bg, floor]) => {
    const ratio = contrastRatio(fg, bg);
    return `  ${ratio >= floor ? '✔' : '✖'} ${label.padEnd(34)} ${ratio.toFixed(2)}:1 (needs ${floor})`;
  });

  console.log(
    [
      `✔ Generated from packages/tokens/tokens.json`,
      ``,
      `  ${Object.keys(source.palette).length} palette colours × ${SCALE_STOPS.length} stops`,
      `  ${Object.keys(semantic).length} semantic tokens`,
      ``,
      `  packages/tokens/generated/tokens.css   CSS custom properties (web)`,
      `  packages/tokens/generated/tokens.dart  ThemeData extension (Flutter)`,
      `  packages/tokens/generated/tokens.json  resolved set`,
      `  packages/tokens/src/generated/tokens.ts TypeScript + Tailwind colours`,
      ``,
      `  WCAG AA contrast:`,
      ...report,
      ``,
      changed === 0 ? `  Nothing changed.` : `  ${changed} file${changed === 1 ? '' : 's'} written.`,
    ].join('\n'),
  );

  if (report.some((line) => line.includes('✖'))) {
    console.error(
      `\n✖ A semantic pairing is below the WCAG AA floor. That floor is non-negotiable\n` +
        `  (spec Section 7) — fix the pairing in tokens.json rather than shipping it.\n`,
    );
    process.exit(1);
  }
}

try {
  main();
} catch (error) {
  console.error(`✖ Token generation failed.\n\n  ${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
}
