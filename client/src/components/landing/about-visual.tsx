/**
 * The still life beside the "ancestral wisdom" copy: a singing bowl, a mortar, and a
 * bundle of herbs on a linen ground.
 *
 * Squarer and quieter than the hero — it sits next to a block of running text, and a
 * second busy composition on the same page would compete with it.
 */
export function AboutVisual(): React.ReactElement {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 400 400"
      className="h-auto w-full rounded-2xl"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient id="dg-about-brass" x1="0" y1="0" x2="0.6" y2="1">
          <stop offset="0%" stopColor="var(--dg-copper-200)" />
          <stop offset="42%" stopColor="var(--dg-copper-400)" />
          <stop offset="100%" stopColor="var(--dg-copper-800)" />
        </linearGradient>

        <linearGradient id="dg-about-mortar" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--dg-clay-100)" />
          <stop offset="100%" stopColor="var(--dg-clay-400)" />
        </linearGradient>

        <linearGradient id="dg-about-ground" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="var(--dg-manuscript-100)" />
          <stop offset="60%" stopColor="var(--dg-manuscript-200)" />
          <stop offset="100%" stopColor="var(--dg-clay-300)" />
        </linearGradient>
      </defs>

      <rect width="400" height="400" fill="url(#dg-about-ground)" />

      {/* Linen weave — two sets of hairlines, barely visible, so the ground has a
          texture instead of being a flat wash. */}
      <g stroke="var(--dg-clay-400)" strokeWidth="0.5" opacity="0.16">
        {Array.from({ length: 21 }, (_, index) => (
          <line key={`h${index}`} x1="0" y1={index * 20} x2="400" y2={index * 20} />
        ))}
        {Array.from({ length: 21 }, (_, index) => (
          <line key={`v${index}`} x1={index * 20} y1="0" x2={index * 20} y2="400" />
        ))}
      </g>

      <ellipse cx="200" cy="286" rx="130" ry="18" fill="var(--dg-ink-900)" opacity="0.09" />

      {/* Singing bowl. */}
      <g>
        <path
          d="M124 214C124 250 154 280 200 280C246 280 276 250 276 214C276 206 268 202 200 202C132 202 124 206 124 214Z"
          fill="url(#dg-about-brass)"
        />
        <ellipse cx="200" cy="206" rx="76" ry="17" fill="var(--dg-copper-300)" />
        <ellipse cx="200" cy="207" rx="64" ry="12" fill="var(--dg-copper-800)" opacity="0.5" />
        {/* Hammered rings on the outer wall. */}
        <path
          d="M136 226C160 236 240 236 264 226"
          stroke="var(--dg-copper-200)"
          strokeWidth="1.5"
          opacity="0.55"
          fill="none"
        />
        <path
          d="M144 248C168 258 232 258 256 248"
          stroke="var(--dg-copper-200)"
          strokeWidth="1.5"
          opacity="0.4"
          fill="none"
        />
        {/* One highlight, upper left. */}
        <path
          d="M146 222C150 244 164 262 182 270"
          stroke="var(--dg-manuscript-50)"
          strokeWidth="7"
          strokeLinecap="round"
          opacity="0.35"
          fill="none"
        />
      </g>

      {/* Mallet, resting against the bowl. */}
      <g transform="rotate(-24 296 264)">
        <rect x="288" y="216" width="11" height="72" rx="5" fill="var(--dg-copper-700)" />
        <circle cx="293" cy="212" r="15" fill="var(--dg-copper-500)" />
        <circle cx="289" cy="208" r="5" fill="var(--dg-manuscript-50)" opacity="0.3" />
      </g>

      {/* Mortar, front left. */}
      <g>
        <path
          d="M56 240C56 268 74 288 100 288C126 288 144 268 144 240C144 234 138 231 100 231C62 231 56 234 56 240Z"
          fill="url(#dg-about-mortar)"
        />
        <ellipse cx="100" cy="234" rx="44" ry="10" fill="var(--dg-clay-200)" />
        <ellipse cx="100" cy="235" rx="34" ry="6" fill="var(--dg-clay-400)" opacity="0.7" />
        {/* Ground powder in the well. */}
        <ellipse cx="100" cy="235" rx="24" ry="4" fill="var(--dg-copper-300)" opacity="0.6" />
      </g>

      {/* Herb bundle, front right. */}
      <g>
        <path
          d="M300 292C304 262 316 236 336 216"
          stroke="var(--dg-tulsi-700)"
          strokeWidth="2.5"
          strokeLinecap="round"
          fill="none"
        />
        <path
          d="M310 292C308 264 302 240 288 220"
          stroke="var(--dg-tulsi-600)"
          strokeWidth="2.5"
          strokeLinecap="round"
          fill="none"
        />
        <path d="M336 216C322 214 310 202 308 188C324 188 334 200 338 214Z" fill="var(--dg-tulsi-500)" />
        <path d="M288 220C300 214 308 200 306 186C292 190 284 204 284 218Z" fill="var(--dg-tulsi-600)" />
        <path d="M318 250C306 246 298 234 298 220C312 222 320 234 322 248Z" fill="var(--dg-tulsi-400)" />
        <path d="M300 268C312 262 318 250 316 236C304 240 298 252 298 266Z" fill="var(--dg-tulsi-500)" opacity="0.9" />
        {/* Twine. */}
        <path
          d="M296 278C302 274 312 274 318 278"
          stroke="var(--dg-copper-600)"
          strokeWidth="3"
          strokeLinecap="round"
          fill="none"
        />
      </g>

      {/* Scattered leaves on the cloth. */}
      <path d="M150 316C164 306 184 306 196 314C182 324 162 324 150 316Z" fill="var(--dg-tulsi-500)" opacity="0.85" />
      <path d="M214 330C226 320 244 320 256 326C244 338 226 338 214 330Z" fill="var(--dg-tulsi-600)" opacity="0.7" />
    </svg>
  );
}
