/** Minimal lotus mark for the public header and footer. */
export function LotusMark({ className = '' }: { className?: string }): React.ReactElement {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 40 40"
      className={className}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <circle cx="20" cy="20" r="19" stroke="currentColor" strokeWidth="1" />
      <path
        d="M20 28C14 24 10 19 10 14C10 10 13 8 16 10C17 12 18 14 20 16C22 14 23 12 24 10C27 8 30 10 30 14C30 19 26 24 20 28Z"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path
        d="M20 16V10M14 18L10 16M26 18L30 16"
        stroke="currentColor"
        strokeWidth="1"
        strokeLinecap="round"
      />
    </svg>
  );
}
