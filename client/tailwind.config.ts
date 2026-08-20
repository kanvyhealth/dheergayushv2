import { radius, shadow, tailwindColors, typography } from '@dheergayush/tokens';
import type { Config } from 'tailwindcss';

/**
 * Colours, radii and type come from `@dheergayush/tokens`, which generates them from
 * `tokens.json`. The colour values here are `var(--dg-*)` references rather than
 * hexes — the hexes live in exactly one place, `generated/tokens.css`, and nothing in
 * a component may write one (CLAUDE.md conventions).
 *
 * Phase 1 duplicated the palette here by hand; this is what removed that duplication.
 */
const config: Config = {
  /*
   * `../packages`, not `../../packages`. The second `..` was left behind when the repo
   * was flattened to `client/` + `server/`; it resolves above the filesystem root, which
   * Turbopack refuses outright — `pnpm dev` was returning a 500 on every route before
   * this was corrected. It also means the UI kit's own class names are scanned again,
   * so a variant only used inside `packages/ui` is no longer purged out of the build.
   */
  content: ['./src/**/*.{ts,tsx}', '../packages/ui/src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: tailwindColors as unknown as Record<string, string>,

      fontFamily: {
        // Two families, doing different jobs — see `src/app/fonts.ts`. `font-display` is
        // the editorial serif and is opted into per heading; everything else, including
        // every heading that is really UI chrome, stays on Poppins via `body`.
        display: ['var(--font-cormorant)', 'Georgia', 'Times New Roman', 'serif'],
        body: ['var(--font-poppins)', 'system-ui', 'sans-serif'],
        serif: ['var(--font-cormorant)', 'Georgia', 'serif'],
        devanagari: ['var(--font-noto-devanagari)', 'serif'],
        malayalam: ['var(--font-noto-malayalam)', 'sans-serif'],
        mono: [typography.family.mono],
      },

      borderRadius: Object.fromEntries(
        Object.entries(radius).map(([name, value]) => [
          name,
          value === 9999 ? '9999px' : `${value}px`,
        ]),
      ),

      boxShadow: shadow,

      spacing: {
        // The 44px minimum interactive target, as a first-class utility: `min-h-touch`.
        // A token rather than a magic number so no component can quietly ship a 32px
        // button (spec Section 7).
        touch: '44px',
      },

      // The dark UI leans on wide, low-opacity blurs. Tailwind's default backdrop
      // scale stops at 24px, which is not enough separation over a gradient field.
      backdropBlur: {
        xs: '2px',
        '2xl': '32px',
        '3xl': '48px',
      },

      // Used by the hero orbs and the section dividers.
      backgroundImage: {
        'dg-grid':
          'linear-gradient(var(--dg-border-subtle) 1px, transparent 1px), linear-gradient(90deg, var(--dg-border-subtle) 1px, transparent 1px)',
      },

      backgroundSize: {
        'dg-grid': '72px 72px',
      },
    },
  },
  plugins: [],
};

export default config;
