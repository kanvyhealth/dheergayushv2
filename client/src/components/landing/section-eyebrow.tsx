/**
 * The label that opens a section: a copper rule, then spaced capitals.
 *
 * The rules are `::before`/`::after` in `marketing.css` rather than markup, so a screen
 * reader hears the label and nothing else.
 */
export function SectionEyebrow({
  children,
  align = 'start',
  tone = 'default',
  className = '',
}: {
  children: React.ReactNode;
  /** `center` adds the matching rule on the right so the label sits on the axis. */
  align?: 'start' | 'center';
  /** `inverse` on the dark green bands, where copper goes muddy. */
  tone?: 'default' | 'inverse';
  className?: string;
}): React.ReactElement {
  return (
    <p
      className={[
        'landing-eyebrow',
        align === 'center' ? 'landing-eyebrow-center' : '',
        tone === 'inverse' ? 'landing-eyebrow-inverse' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {children}
    </p>
  );
}

/** The rule-and-diamond mark under the hero subhead. Decorative, hidden from AT. */
export function Ornament({ className = '' }: { className?: string }): React.ReactElement {
  return (
    <div aria-hidden="true" className={`landing-ornament ${className}`}>
      <span />
    </div>
  );
}
