/**
 * The three small still lifes used in the feature strip and the product cards.
 *
 * One component with a `kind` rather than three files: they share a ground, a contact
 * shadow and a leaf, and the only thing that really differs is the object standing on
 * it. `tone` switches the palette for the dark green band, where the ivory ground and
 * the ink shadow both disappear.
 */
export type RemedyKind = 'consultation' | 'prescription' | 'medicine';

/**
 * Picks a stable variant from a string.
 *
 * The catalogue renders one of these per product. With a single silhouette a page of
 * thirty medicines is thirty identical bottles, which reads as a broken image loop
 * rather than as a range — and randomising it would give the same product a different
 * shape on every render and on every server/client pass. Hashing the slug means a
 * product looks the same every time anyone loads it, without a database column for
 * something that is decoration.
 */
export function remedyVariant(seed: string, count = 3): number {
  let hash = 0;
  for (let index = 0; index < seed.length; index += 1) {
    hash = (hash * 31 + seed.charCodeAt(index)) | 0;
  }
  return Math.abs(hash) % count;
}

/** The three medicine silhouettes, and the glass each is blown from. */
const VESSELS = [
  // Tall amber bottle.
  { body: 'M72 40C72 48 62 52 62 64V116C62 121 65 124 70 124H90C95 124 98 121 98 116V64C98 52 88 48 88 40Z', cap: { x: 70, y: 24, w: 20, h: 16 }, glass: ['--dg-copper-300', '--dg-copper-500', '--dg-copper-800'], label: { x: 62, y: 74, w: 36, h: 36 } },
  // Squat jar with a wide shoulder — churnas and lehyams.
  { body: 'M60 56C60 50 64 46 70 46H90C96 46 100 50 100 56V114C100 120 96 124 90 124H70C64 124 60 120 60 114Z', cap: { x: 64, y: 32, w: 32, h: 15 }, glass: ['--dg-tulsi-400', '--dg-tulsi-600', '--dg-tulsi-900'], label: { x: 60, y: 76, w: 40, h: 32 } },
  // Narrow phial — taila and arishtas.
  { body: 'M74 42C74 50 66 54 66 68V118C66 122 68 124 72 124H88C92 124 94 122 94 118V68C94 54 86 50 86 42Z', cap: { x: 72, y: 26, w: 16, h: 16 }, glass: ['--dg-clay-200', '--dg-copper-400', '--dg-copper-700'], label: { x: 66, y: 80, w: 28, h: 30 } },
] as const;

export function RemedyVisual({
  kind,
  tone = 'light',
  variant = 0,
  className = '',
}: {
  kind: RemedyKind;
  tone?: 'light' | 'inverse';
  /** Only meaningful for `medicine`. Use `remedyVariant(slug)` to derive it. */
  variant?: number;
  className?: string;
}): React.ReactElement {
  const vessel = VESSELS[variant % VESSELS.length] as (typeof VESSELS)[number];
  const gradientId = `dg-remedy-glass-${kind}-${tone}-${variant % VESSELS.length}`;
  const shadow = tone === 'inverse' ? 'var(--dg-tulsi-900)' : 'var(--dg-ink-900)';
  const paper = tone === 'inverse' ? 'var(--dg-manuscript-100)' : 'var(--dg-manuscript-50)';
  const leaf = tone === 'inverse' ? 'var(--dg-tulsi-400)' : 'var(--dg-tulsi-500)';
  const leafDeep = tone === 'inverse' ? 'var(--dg-tulsi-300)' : 'var(--dg-tulsi-700)';

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 160 160"
      className={className}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={`var(${vessel.glass[0]})`} />
          <stop offset="55%" stopColor={`var(${vessel.glass[1]})`} />
          <stop offset="100%" stopColor={`var(${vessel.glass[2]})`} />
        </linearGradient>
      </defs>

      <ellipse cx="80" cy="138" rx="46" ry="7" fill={shadow} opacity={tone === 'inverse' ? 0.45 : 0.12} />

      {kind === 'consultation' ? (
        <g>
          {/* A handset on a stand — the consultation is a video call. */}
          <rect x="52" y="30" width="56" height="94" rx="9" fill={paper} />
          <rect
            x="52"
            y="30"
            width="56"
            height="94"
            rx="9"
            stroke={tone === 'inverse' ? 'var(--dg-tulsi-600)' : 'var(--dg-clay-300)'}
            strokeWidth="1.5"
          />
          <rect x="59" y="42" width="42" height="58" rx="4" fill="var(--dg-tulsi-700)" opacity="0.9" />
          {/* The practitioner, abstracted — a head and shoulders, no face. */}
          <circle cx="80" cy="63" r="10" fill={paper} opacity="0.9" />
          <path d="M64 92C64 81 71 75 80 75C89 75 96 81 96 92Z" fill={paper} opacity="0.9" />
          <rect x="68" y="108" width="24" height="3" rx="1.5" fill="var(--dg-clay-300)" />
          <circle cx="80" cy="36" r="1.6" fill="var(--dg-copper-500)" />
        </g>
      ) : null}

      {kind === 'prescription' ? (
        <g>
          {/* A prescription sheet with a wax seal. */}
          <rect x="42" y="26" width="76" height="98" rx="3" fill={paper} />
          <rect
            x="42"
            y="26"
            width="76"
            height="98"
            rx="3"
            stroke={tone === 'inverse' ? 'var(--dg-tulsi-600)' : 'var(--dg-clay-300)'}
            strokeWidth="1.5"
          />
          <rect x="54" y="42" width="34" height="3" rx="1.5" fill="var(--dg-tulsi-800)" />
          <rect x="54" y="54" width="52" height="2" rx="1" fill="var(--dg-clay-400)" />
          <rect x="54" y="63" width="52" height="2" rx="1" fill="var(--dg-clay-400)" />
          <rect x="54" y="72" width="38" height="2" rx="1" fill="var(--dg-clay-400)" />
          <rect x="54" y="81" width="46" height="2" rx="1" fill="var(--dg-clay-400)" />
          {/* The seal — the registration number is what makes a script real. */}
          <circle cx="98" cy="104" r="12" fill="var(--dg-copper-600)" />
          <circle cx="98" cy="104" r="8" fill="none" stroke={paper} strokeWidth="1" opacity="0.7" />
          <path
            d="M98 109C94 106 92 103 92 100C92 98 94 97 95 99C96 100 97 101 98 103C99 101 100 100 101 99C102 97 104 98 104 100C104 103 102 106 98 109Z"
            fill={paper}
            opacity="0.85"
          />
        </g>
      ) : null}

      {kind === 'medicine' ? (
        <g>
          {/* Cap, vessel, one highlight stripe, paper label. */}
          <rect
            x={vessel.cap.x}
            y={vessel.cap.y}
            width={vessel.cap.w}
            height={vessel.cap.h}
            rx="2"
            fill="var(--dg-ink-800)"
          />
          <path d={vessel.body} fill={`url(#${gradientId})`} />
          <rect
            x={vessel.label.x + 4}
            y={vessel.label.y - 14}
            width="4"
            height={vessel.label.h + 24}
            rx="2"
            fill="var(--dg-manuscript-50)"
            opacity="0.35"
          />
          <rect
            x={vessel.label.x}
            y={vessel.label.y}
            width={vessel.label.w}
            height={vessel.label.h}
            rx="1.5"
            fill={paper}
            opacity="0.95"
          />
          <rect
            x={vessel.label.x + 6}
            y={vessel.label.y + 8}
            width={vessel.label.w - 12}
            height="2.5"
            rx="1.25"
            fill="var(--dg-tulsi-800)"
          />
          <rect
            x={vessel.label.x + 8}
            y={vessel.label.y + 16}
            width={vessel.label.w - 16}
            height="1.5"
            rx="0.75"
            fill="var(--dg-clay-400)"
          />
          <circle
            cx={vessel.label.x + vessel.label.w / 2}
            cy={vessel.label.y + vessel.label.h - 8}
            r="4.5"
            fill="none"
            stroke="var(--dg-copper-500)"
            strokeWidth="1"
          />
        </g>
      ) : null}

      {/* One leaf at the base, common to all three. */}
      <path d="M104 130C112 118 128 112 140 114C133 128 119 134 104 132Z" fill={leaf} />
      <path d="M28 132C36 120 50 114 62 116C55 128 43 134 28 134Z" fill={leafDeep} opacity="0.8" />
    </svg>
  );
}
