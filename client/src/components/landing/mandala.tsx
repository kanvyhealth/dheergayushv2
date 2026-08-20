/**
 * The mandala watermark.
 *
 * Three near-identical copies of this were inlined in the landing page. It is one
 * component now with a `petals` count, because the two variants that existed differed
 * only in how many times the same path was rotated.
 *
 * Drawn at 0.5px stroke and shown at 8% opacity by `.landing-mandala` — it is paper
 * texture, not an illustration, and anything heavier competes with the headline it sits
 * behind.
 */
export function Mandala({
  className = '',
  petals = 8,
  rings = 3,
}: {
  className?: string;
  petals?: number;
  rings?: number;
}): React.ReactElement {
  const ringRadii = Array.from({ length: rings }, (_, index) => 90 - index * 20);
  const angles = Array.from({ length: petals }, (_, index) => (index * 360) / petals);

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 200 200"
      className={className}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      {ringRadii.map((radius) => (
        <circle key={radius} cx="100" cy="100" r={radius} stroke="currentColor" strokeWidth="0.5" />
      ))}

      {angles.map((angle) => (
        <path
          key={angle}
          d="M100 20C86 48 86 72 100 100C114 72 114 48 100 20Z"
          stroke="currentColor"
          strokeWidth="0.5"
          transform={`rotate(${angle} 100 100)`}
        />
      ))}

      {angles.map((angle) => (
        <ellipse
          key={`inner-${angle}`}
          cx="100"
          cy="100"
          rx="10"
          ry="34"
          stroke="currentColor"
          strokeWidth="0.5"
          transform={`rotate(${angle + 180 / petals} 100 100)`}
        />
      ))}
    </svg>
  );
}
