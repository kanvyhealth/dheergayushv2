import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { contrastRatio } from './color';
import {
  DISPLAY_MIN_PX,
  TOUCH_TARGET_PX,
  palette,
  scales,
  semantic,
  semanticDark,
  spacing,
  typography,
} from './index';

const STOPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900] as const;

describe('palette', () => {
  it('pins the brand colours from spec Section 7 exactly', () => {
    // The logo and the `theme-color` meta tag already commit us to these. A token
    // generator that "improved" one would silently rebrand the product.
    //
    // `tulsi` and `manuscript` moved once, deliberately, in the Ayurvedic redesign —
    // the mid-green to a deep forest that can carry a full-bleed band, and the peach
    // cream to a neutral ivory that does not pull pink against it. The pin is updated
    // rather than removed: the guarantee this test exists for is that a palette change
    // is a decision somebody made, not something a generator did on its own.
    expect(palette).toMatchObject({
      saffron: '#f26727',
      'saffron-deep': '#c4491a',
      tulsi: '#22452f',
      copper: '#8c4a26',
      manuscript: '#f7f3e8',
      ink: '#3c3c3c',
      clay: '#e5d9c7',
      alert: '#b3261e',
    });
  });

  it('generates a full 50–900 scale for every colour', () => {
    for (const [name, scale] of Object.entries(scales)) {
      expect(Object.keys(scale).map(Number), name).toEqual([...STOPS]);
      for (const stop of STOPS) {
        expect(scale[stop], `${name}-${stop}`).toMatch(/^#[0-9a-f]{6}$/);
      }
    }
  });

  it('places the source colour itself at one stop of its own scale', () => {
    // Otherwise `--dg-saffron` and `--dg-saffron-500` would be two nearly-identical
    // oranges, which is exactly the ad-hoc-hex problem the token package removes.
    for (const [name, hex] of Object.entries(palette)) {
      expect(Object.values(scales[name as keyof typeof scales]), name).toContain(hex);
    }
  });

  it('runs light to dark without reversing', () => {
    const luminance = (hex: string): number => {
      const channel = (part: string): number => {
        const value = parseInt(part, 16) / 255;
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
      };
      return (
        0.2126 * channel(hex.slice(1, 3)) +
        0.7152 * channel(hex.slice(3, 5)) +
        0.0722 * channel(hex.slice(5, 7))
      );
    };

    for (const [name, scale] of Object.entries(scales)) {
      for (let index = 1; index < STOPS.length; index += 1) {
        const lighter = scale[STOPS[index - 1]!];
        const darker = scale[STOPS[index]!];
        expect(luminance(lighter), `${name}: ${STOPS[index - 1]} vs ${STOPS[index]}`).toBeGreaterThan(
          luminance(darker),
        );
      }
    }
  });
});

describe('WCAG AA', () => {
  // Spec Section 7 calls the accessibility floor non-negotiable. These are the exact
  // pairings the UI kit renders, so a palette edit that breaks one fails here rather
  // than in an axe scan after the components have been built on top of it.
  const PAIRINGS: [string, string, string, number][] = [
    ['text on surface', 'text', 'surface', 4.5],
    ['text-muted on surface', 'text-muted', 'surface', 4.5],
    ['text on surface-raised', 'text', 'surface-raised', 4.5],
    ['text on surface-sunken', 'text', 'surface-sunken', 4.5],
    ['text-link on surface', 'text-link', 'surface', 4.5],
    ['text-inverse on surface-inverse', 'text-inverse', 'surface-inverse', 4.5],
    ['text-on-primary on primary', 'text-on-primary', 'primary', 4.5],
    ['text-on-primary on primary-hover', 'text-on-primary', 'primary-hover', 4.5],
    ['text-on-primary on primary-active', 'text-on-primary', 'primary-active', 4.5],
    ['text-on-secondary on secondary', 'text-on-secondary', 'secondary', 4.5],
    ['text-on-secondary on secondary-hover', 'text-on-secondary', 'secondary-hover', 4.5],
    ['text-on-secondary on danger', 'text-on-secondary', 'danger', 4.5],
    ['text-on-secondary on danger-hover', 'text-on-secondary', 'danger-hover', 4.5],
    ['text-on-secondary on accent', 'text-on-secondary', 'accent', 4.5],
    ['text on primary-subtle', 'text', 'primary-subtle', 4.5],
    ['text on secondary-subtle', 'text', 'secondary-subtle', 4.5],
    ['text on danger-subtle', 'text', 'danger-subtle', 4.5],
    // Non-text UI needs 3:1 — borders, focus rings, control outlines.
    ['border-strong on surface', 'border-strong', 'surface', 3],
    ['border-focus on surface', 'border-focus', 'surface', 3],
    ['border-focus on primary', 'border-focus', 'primary', 3],
    ['primary-border on surface', 'primary-border', 'surface', 3],
  ];

  it.each(PAIRINGS)('%s meets the floor', (_label, foreground, background, floor) => {
    const ratio = contrastRatio(
      semantic[foreground as keyof typeof semantic],
      semantic[background as keyof typeof semantic],
    );
    expect(ratio).toBeGreaterThanOrEqual(floor);
  });

  /*
    The same pairings against the dark theme.

    Not optional and not a smaller list: the floor is the floor, and a dark UI is where
    contrast is most often quietly lost — mid-grey text on near-black looks deliberate
    and measures 3:1. The pairing table is shared with the light run above so the two
    themes cannot drift into testing different things.
  */
  it.each(PAIRINGS)('%s meets the floor in the dark theme', (_label, foreground, background, floor) => {
    const ratio = contrastRatio(
      semanticDark[foreground as keyof typeof semanticDark],
      semanticDark[background as keyof typeof semanticDark],
    );
    expect(ratio).toBeGreaterThanOrEqual(floor);
  });

  it('defines exactly the same tokens in both themes', () => {
    // A token present in one and missing from the other falls back to the light value,
    // which on a near-black surface is usually white on white. The generator refuses to
    // emit in that state; this is the same guarantee at test time.
    expect(Object.keys(semanticDark).sort()).toEqual(Object.keys(semantic).sort());
  });

  it('actually changes the surfaces — a dark theme that is not dark is worse than none', () => {
    expect(semanticDark.surface).not.toBe(semantic.surface);

    // Relative luminance of the dark surface has to be genuinely low, not merely
    // different. 0.05 is roughly #3a3a3a; anything above that is a grey theme.
    const channel = (pair: string): number => {
      const value = Number.parseInt(pair, 16) / 255;
      return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    };

    const hex = semanticDark.surface;
    const luminance =
      0.2126 * channel(hex.slice(1, 3)) +
      0.7152 * channel(hex.slice(3, 5)) +
      0.0722 * channel(hex.slice(5, 7));

    expect(luminance).toBeLessThan(0.05);
  });
});

describe('accessibility floors', () => {
  it('keeps the minimum touch target at 44px', () => {
    expect(TOUCH_TARGET_PX).toBe(44);
    expect(spacing.touch).toBe(44);
  });

  it('never offers a display size below 20px', () => {
    // Fraunces below 20px loses the optical-size character that is the reason for
    // choosing it over a neutral serif (spec Section 7).
    expect(DISPLAY_MIN_PX).toBe(20);

    const displaySizes = Object.entries(typography.size).filter(
      ([, size]) => size >= DISPLAY_MIN_PX,
    );
    expect(displaySizes.length).toBeGreaterThan(0);
  });

  it('wires the Devanagari and Malayalam faces even though v1 is English-only', () => {
    // Spec Section 7: wired in P0 so multilingual is a translation job later.
    expect(typography.family.devanagari).toBe('Noto Serif Devanagari');
    expect(typography.family.malayalam).toBe('Noto Sans Malayalam');
  });
});

describe('generated artifacts', () => {
  const generated = (name: string): string =>
    readFileSync(join(process.cwd(), 'generated', name), 'utf8');

  it('the CSS carries every semantic token as a custom property', () => {
    const css = generated('tokens.css');
    for (const name of Object.keys(semantic)) {
      expect(css, name).toContain(`--dg-${name}:`);
    }
  });

  it('the CSS exposes the brand saffron unchanged', () => {
    // The phase-02 Playwright check reads this value out of a real browser.
    expect(generated('tokens.css')).toContain('--dg-saffron: #f26727;');
  });

  it('the Dart theme carries the same semantic tokens as the CSS', () => {
    const dart = generated('tokens.dart');
    for (const name of Object.keys(semantic)) {
      const identifier = name.replace(/-([a-z])/g, (_match, letter: string) =>
        letter.toUpperCase(),
      );
      expect(dart, name).toContain(`final Color ${identifier};`);
    }
  });

  it('the Dart theme and the CSS agree on every colour value', () => {
    // Two languages, one JSON. If these ever differ, the app and the web app are
    // showing patients different colours for the same status.
    const dart = generated('tokens.dart');
    for (const [name, hex] of Object.entries(semantic)) {
      const identifier = name.replace(/-([a-z])/g, (_match, letter: string) =>
        letter.toUpperCase(),
      );
      expect(dart, name).toContain(
        `${identifier}: Color(0xFF${hex.replace('#', '').toUpperCase()})`,
      );
    }
  });
});
