/**
 * The hero still life.
 *
 * One SVG, no external assets. The reference this design follows leads with a product
 * photograph; there is no photography for this product yet, and a stock image of
 * somebody else's bottles would be worse than an illustration that shows ours.
 *
 * Everything is drawn from token variables rather than hexes, so the composition
 * re-skins with the palette like the rest of the page. `aria-hidden` because it is
 * decoration — the hero already says what the product is in text.
 */
export function HeroVisual(): React.ReactElement {
  return (
    // `max-w-2xl`, raised from `lg` when the shell lost its max-width — a 512px plate in
    // a 740px column left a corridor of empty page between the headline and the art.
    <div className="relative mx-auto w-full max-w-2xl">
      {/*
        The viewBox is cropped to the arrangement rather than starting at 0,0. Drawn on a
        480×600 canvas the objects occupy roughly y 30–490, and the untouched 110px below
        the plinth rendered as a band of empty plate under the composition.
      */}
      <svg
        aria-hidden="true"
        viewBox="0 12 480 498"
        className="landing-hero-plate h-auto w-full"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          {/* Amber glass, lit from the upper left. */}
          <linearGradient id="dg-hero-glass" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="var(--dg-copper-300)" />
            <stop offset="45%" stopColor="var(--dg-copper-500)" />
            <stop offset="100%" stopColor="var(--dg-copper-800)" />
          </linearGradient>

          {/* The canister — deep green card stock with a turned edge. */}
          <linearGradient id="dg-hero-canister" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="var(--dg-tulsi-700)" />
            <stop offset="35%" stopColor="var(--dg-tulsi-800)" />
            <stop offset="100%" stopColor="var(--dg-tulsi-900)" />
          </linearGradient>

          <linearGradient id="dg-hero-copper" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="var(--dg-copper-200)" />
            <stop offset="50%" stopColor="var(--dg-copper-500)" />
            <stop offset="100%" stopColor="var(--dg-copper-700)" />
          </linearGradient>

          <linearGradient id="dg-hero-plinth" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--dg-manuscript-50)" />
            <stop offset="55%" stopColor="var(--dg-clay-200)" />
            <stop offset="100%" stopColor="var(--dg-clay-400)" />
          </linearGradient>

          <radialGradient id="dg-hero-halo" cx="0.5" cy="0.5" r="0.5">
            <stop offset="0%" stopColor="var(--dg-manuscript-200)" stopOpacity="0.9" />
            <stop offset="100%" stopColor="var(--dg-manuscript-200)" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Wall halo behind the arrangement. */}
        <circle cx="270" cy="230" r="190" fill="url(#dg-hero-halo)" />

        {/*
          The frond shadow falling across the wall — a spine with leaflets stepped along
          it, rather than three blobs. Low-opacity ink rather than a green, because a
          shadow is an absence of light and not a colour: a green one reads as a painted
          leaf on the wall instead of as light through a window.
        */}
        <g fill="var(--dg-ink-900)" opacity="0.055" transform="rotate(-24 430 60)">
          <path
            d="M430 34C438 90 436 150 424 206"
            stroke="var(--dg-ink-900)"
            strokeWidth="3"
            fill="none"
          />
          {Array.from({ length: 9 }, (_, index) => {
            const y = 44 + index * 19;
            // Leaflets shorten towards the tip, and the spine drifts left as it falls.
            const length = 62 - index * 4.5;
            const x = 430 - index * 0.8;
            return (
              <g key={y}>
                <path d={`M${x} ${y}C${x + length * 0.6} ${y - 12} ${x + length} ${y - 4} ${x + length} ${y + 8}C${x + length * 0.5} ${y + 10} ${x + 12} ${y + 8} ${x} ${y}Z`} />
                <path d={`M${x} ${y}C${x - length * 0.6} ${y - 12} ${x - length} ${y - 4} ${x - length} ${y + 8}C${x - length * 0.5} ${y + 10} ${x - 12} ${y + 8} ${x} ${y}Z`} />
              </g>
            );
          })}
        </g>

        {/* Contact shadow — one soft ellipse under the whole group. */}
        <ellipse cx="240" cy="470" rx="180" ry="16" fill="var(--dg-ink-900)" opacity="0.1" />

        {/* Stone plinth. */}
        <g>
          <rect x="52" y="432" width="376" height="46" rx="5" fill="url(#dg-hero-plinth)" />
          <rect x="52" y="432" width="376" height="4" rx="2" fill="var(--dg-manuscript-50)" opacity="0.7" />
          <rect x="52" y="478" width="376" height="10" rx="3" fill="var(--dg-clay-400)" opacity="0.55" />
        </g>

        {/* ── Copper vessel, back left ─────────────────────────────────── */}
        <g>
          <path
            d="M96 380C96 366 108 358 128 358C148 358 160 366 160 380C160 408 148 432 128 432C108 432 96 408 96 380Z"
            fill="url(#dg-hero-copper)"
          />
          <ellipse cx="128" cy="360" rx="32" ry="8" fill="var(--dg-copper-200)" />
          <ellipse cx="128" cy="360" rx="24" ry="5" fill="var(--dg-copper-800)" opacity="0.55" />
          <path
            d="M106 372C110 388 118 400 128 404"
            stroke="var(--dg-manuscript-50)"
            strokeOpacity="0.4"
            strokeWidth="4"
            strokeLinecap="round"
            fill="none"
          />
        </g>

        {/* ── Green canister ───────────────────────────────────────────── */}
        <g>
          <rect x="268" y="212" width="96" height="220" rx="8" fill="url(#dg-hero-canister)" />
          <ellipse cx="316" cy="214" rx="48" ry="10" fill="var(--dg-tulsi-700)" />
          <ellipse cx="316" cy="214" rx="40" ry="7" fill="var(--dg-tulsi-900)" opacity="0.6" />
          {/* Turned copper bands top and bottom. */}
          <rect x="268" y="232" width="96" height="3" fill="var(--dg-copper-400)" opacity="0.75" />
          <rect x="268" y="416" width="96" height="3" fill="var(--dg-copper-400)" opacity="0.75" />
          {/* Label block, kept abstract — a legible fake product name is a lie. */}
          <g opacity="0.85">
            <circle cx="316" cy="288" r="17" fill="none" stroke="var(--dg-copper-300)" strokeWidth="1.2" />
            <path
              d="M316 297C310 293 306 288 306 283C306 279 309 278 311 280C312 282 314 284 316 286C318 284 320 282 321 280C323 278 326 279 326 283C326 288 322 293 316 297Z"
              fill="var(--dg-copper-300)"
              opacity="0.9"
            />
            <rect x="288" y="322" width="56" height="3" rx="1.5" fill="var(--dg-manuscript-200)" opacity="0.8" />
            <rect x="298" y="334" width="36" height="2" rx="1" fill="var(--dg-manuscript-300)" opacity="0.6" />
          </g>
          {/* Specular edge. */}
          <rect x="274" y="222" width="6" height="200" rx="3" fill="var(--dg-manuscript-50)" opacity="0.12" />
        </g>

        {/* ── Amber bottle, front centre ───────────────────────────────── */}
        <g>
          {/* Dropper cap. */}
          <rect x="182" y="238" width="34" height="30" rx="4" fill="var(--dg-ink-800)" />
          <rect x="186" y="242" width="26" height="4" rx="2" fill="var(--dg-ink-600)" opacity="0.8" />
          <rect x="192" y="266" width="14" height="14" fill="var(--dg-copper-800)" opacity="0.7" />
          {/* Shoulder and body. */}
          <path
            d="M186 280C186 292 168 300 168 320V420C168 428 174 432 182 432H216C224 432 230 428 230 420V320C230 300 212 292 212 280Z"
            fill="url(#dg-hero-glass)"
          />
          {/* Glass highlight — one stripe, not a sheen on every face. */}
          <rect x="176" y="312" width="7" height="96" rx="3.5" fill="var(--dg-manuscript-50)" opacity="0.35" />
          {/* Paper label. */}
          <rect x="170" y="336" width="58" height="72" rx="2" fill="var(--dg-manuscript-50)" opacity="0.95" />
          <rect x="180" y="350" width="38" height="2.5" rx="1.25" fill="var(--dg-tulsi-800)" opacity="0.8" />
          <rect x="186" y="360" width="26" height="2" rx="1" fill="var(--dg-ink-400)" opacity="0.7" />
          <rect x="180" y="382" width="38" height="1.5" rx="0.75" fill="var(--dg-clay-400)" />
          <rect x="180" y="389" width="30" height="1.5" rx="0.75" fill="var(--dg-clay-400)" />
          <circle cx="199" cy="371" r="5" fill="none" stroke="var(--dg-copper-500)" strokeWidth="1" />
        </g>

        {/* ── Copper instrument leaning against the plinth ─────────────── */}
        <path
          d="M392 244C420 268 424 316 404 360C392 386 380 410 378 432"
          stroke="url(#dg-hero-copper)"
          strokeWidth="7"
          strokeLinecap="round"
          fill="none"
        />
        <path
          d="M392 244C400 250 406 258 410 268"
          stroke="var(--dg-copper-200)"
          strokeWidth="3"
          strokeLinecap="round"
          fill="none"
          opacity="0.8"
        />

        {/* ── Botanicals ───────────────────────────────────────────────── */}
        <g>
          {/* Stem rising behind the bottle. */}
          <path
            d="M244 432C240 388 236 340 246 296"
            stroke="var(--dg-tulsi-600)"
            strokeWidth="2.5"
            fill="none"
            strokeLinecap="round"
          />
          <path
            d="M246 320C232 312 224 296 226 280C242 282 252 296 252 314Z"
            fill="var(--dg-tulsi-500)"
          />
          <path
            d="M244 356C258 350 268 336 266 320C250 320 240 334 240 350Z"
            fill="var(--dg-tulsi-600)"
          />
          <path
            d="M242 392C228 386 220 372 222 356C238 358 246 370 246 386Z"
            fill="var(--dg-tulsi-500)"
            opacity="0.85"
          />

          {/* Leaves gathered on the plinth, left. */}
          <path
            d="M60 430C74 410 100 400 124 404C110 424 88 434 62 434Z"
            fill="var(--dg-tulsi-600)"
          />
          <path
            d="M78 430C84 412 100 398 118 394C116 414 102 428 82 432Z"
            fill="var(--dg-tulsi-400)"
            opacity="0.9"
          />

          {/* Leaves, right. */}
          <path
            d="M420 430C406 412 382 402 360 406C374 424 394 434 418 434Z"
            fill="var(--dg-tulsi-700)"
          />
          <path
            d="M404 428C398 410 384 398 366 394C368 412 380 426 400 430Z"
            fill="var(--dg-tulsi-500)"
            opacity="0.9"
          />
        </g>

        {/* Flower, front right — the one bright note in the composition. */}
        <g transform="translate(348 430)">
          {[0, 72, 144, 216, 288].map((deg) => (
            <ellipse
              key={deg}
              cx="0"
              cy="-11"
              rx="6.5"
              ry="11"
              fill="var(--dg-manuscript-50)"
              transform={`rotate(${deg})`}
            />
          ))}
          <circle cx="0" cy="0" r="5" fill="var(--dg-copper-400)" />
        </g>

        {/* Two small fruit, to break the vertical rhythm at the base. */}
        <circle cx="150" cy="444" r="15" fill="var(--dg-tulsi-400)" />
        <circle cx="146" cy="439" r="5" fill="var(--dg-manuscript-50)" opacity="0.28" />
        <circle cx="270" cy="448" r="12" fill="var(--dg-tulsi-500)" />
        <circle cx="267" cy="444" r="4" fill="var(--dg-manuscript-50)" opacity="0.25" />
      </svg>
    </div>
  );
}
