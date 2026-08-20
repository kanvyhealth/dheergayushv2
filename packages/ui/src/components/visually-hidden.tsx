import * as React from 'react';

/**
 * Hides content visually while leaving it in the accessibility tree.
 *
 * Not `display: none` and not `visibility: hidden` — both remove the element from the
 * accessibility tree too, which defeats the purpose. This is the standard clip-rect
 * technique.
 */
export function VisuallyHidden({
  children,
  as: Component = 'span',
}: {
  children: React.ReactNode;
  as?: 'span' | 'div';
}): React.ReactElement {
  return (
    <Component className="absolute h-px w-px overflow-hidden whitespace-nowrap border-0 p-0 [clip:rect(0,0,0,0)] [clip-path:inset(50%)]">
      {children}
    </Component>
  );
}
