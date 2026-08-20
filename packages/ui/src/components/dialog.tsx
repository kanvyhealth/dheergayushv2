'use client';

import * as React from 'react';

import { Button } from './button';
import { cn } from '../utils/cn';

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children?: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
}

/**
 * Built on the native `<dialog>` element with `showModal()`.
 *
 * That gives focus trapping, Escape-to-close, inert background content and the
 * top-layer stacking for free — all four are things a hand-rolled modal gets subtly
 * wrong, and all four matter more here than usual: a dialog in this product is often
 * the emergency disclaimer or a refund confirmation.
 */
export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  className,
}: DialogProps): React.ReactElement {
  const ref = React.useRef<HTMLDialogElement>(null);
  const titleId = React.useId();
  const descriptionId = React.useId();

  React.useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;

    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      // Escape and backdrop dismissal both fire `close`; routing them through one
      // handler keeps React state and the DOM element from disagreeing about `open`.
      onClose={onClose}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        // The dialog element itself fills the viewport behind the panel, so a click
        // landing directly on it is a click on the backdrop.
        if (event.target === ref.current) onClose();
      }}
      className={cn(
        'w-[min(32rem,calc(100vw-2rem))] rounded-lg border border-dg-border p-0',
        'bg-dg-surface-raised text-dg-text shadow-[var(--dg-shadow-lg)]',
        /*
          The scrim, as a literal rgba rather than `bg-dg-surface-inverse/50`.

          The kit's colours resolve to bare `var(--dg-*)` strings, and Tailwind cannot
          substitute an alpha into one — it needs an `rgb(… / <alpha-value>)` form. The
          `/50` produced an invalid colour that was dropped silently, so every dialog in
          the product opened over an undimmed page. This is alpha compositing rather than
          a colour choice, which is the exception `globals.css` already documents.
        */
        'backdrop:bg-[rgb(14_26_20_/_55%)]',
        className,
      )}
    >
      <div className="flex flex-col gap-1 border-b border-dg-border-subtle p-4">
        <h2 id={titleId} className="font-display text-2xl text-dg-text">
          {title}
        </h2>
        {description ? (
          <p id={descriptionId} className="text-sm text-dg-text-muted">
            {description}
          </p>
        ) : null}
      </div>

      {children ? <div className="p-4">{children}</div> : null}

      <div className="flex items-center justify-end gap-2 border-t border-dg-border-subtle p-4">
        {footer ?? (
          <Button variant="ghost" onClick={onClose}>
            Close
          </Button>
        )}
      </div>
    </dialog>
  );
}
