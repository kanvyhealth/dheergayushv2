import * as React from 'react';

import { cn, focusRing, touchTarget } from '../utils/cn';

export interface FieldShellProps {
  id: string;
  label: string;
  /** Helper text. Linked with `aria-describedby`, not just placed nearby. */
  description?: string;
  /** When set, the control is marked invalid and the message is announced. */
  error?: string;
  /**
   * Hides the label visually while keeping it for assistive technology.
   *
   * For dense tables where the column header already says what the control is and a
   * visible label on every row would be noise. **Not** an excuse to drop the label —
   * `label` stays required, because a control with no accessible name is unusable with
   * a screen reader and invisible to axe only if you never run it.
   */
  labelHidden?: boolean;
  required?: boolean;
  children: (ids: { describedBy: string | undefined; invalid: boolean }) => React.ReactNode;
}

/**
 * Label + control + description + error, wired together with the right ARIA.
 *
 * Shared by Input and Select so the wiring exists once. Getting `aria-describedby`
 * wrong is the single most common form accessibility bug, and it is invisible unless
 * you are using a screen reader.
 */
export function FieldShell({
  id,
  label,
  description,
  error,
  labelHidden = false,
  required,
  children,
}: FieldShellProps): React.ReactElement {
  const descriptionId = description ? `${id}-description` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [descriptionId, errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div className="flex flex-col gap-1">
      <label
        htmlFor={id}
        className={cn(
          'text-sm font-medium text-dg-text',
          // `sr-only`, not `display: none` or a zero-size box: the label has to stay in
          // the accessibility tree for `htmlFor` to give the control its name.
          labelHidden && 'sr-only',
        )}
      >
        {label}
        {required ? (
          <span className="ml-1 text-dg-danger" aria-hidden="true">
            *
          </span>
        ) : null}
      </label>

      {children({ describedBy, invalid: Boolean(error) })}

      {description ? (
        <p id={descriptionId} className="text-sm text-dg-text-muted">
          {description}
        </p>
      ) : null}

      {error ? (
        // role="alert" so a validation failure is announced when it appears rather
        // than only when the user happens to navigate back to the field.
        <p id={errorId} role="alert" className="text-sm font-medium text-dg-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

const CONTROL_CLASSES = cn(
  'w-full rounded-md border bg-dg-surface-raised px-3 text-base text-dg-text',
  'placeholder:text-dg-text-muted',
  'disabled:cursor-not-allowed disabled:bg-dg-surface-sunken disabled:opacity-60',
  touchTarget,
  focusRing,
);

export interface InputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'id'> {
  label: string;
  id?: string;
  description?: string;
  error?: string;
  labelHidden?: boolean;
  /**
   * Accessible name for the show/hide control when `type="password"`. Defaults to
   * English so callers that forget still get a named button for screen readers.
   */
  revealLabel?: string;
  hideLabel?: string;
  'data-testid'?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(function Input(
  {
    label,
    id,
    description,
    error,
    labelHidden,
    className,
    required,
    type = 'text',
    revealLabel = 'Show password',
    hideLabel = 'Hide password',
    'data-testid': testId,
    ...rest
  },
  ref,
) {
  // useId rather than a caller-supplied id by default: the gallery renders several
  // of these on one page, and duplicate ids break both `htmlFor` and axe.
  const generatedId = React.useId();
  const inputId = id ?? generatedId;
  const [revealed, setRevealed] = React.useState(false);
  const isPassword = type === 'password';
  const resolvedType = isPassword && revealed ? 'text' : type;

  return (
    <FieldShell
      id={inputId}
      label={label}
      description={description}
      error={error}
      labelHidden={labelHidden}
      required={required}
    >
      {({ describedBy, invalid }) => (
        <div className="relative">
          <input
            ref={ref}
            id={inputId}
            type={resolvedType}
            required={required}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
            data-testid={testId}
            className={cn(
              CONTROL_CLASSES,
              isPassword && 'pr-12',
              invalid ? 'border-dg-danger' : 'border-dg-border-strong',
              className,
            )}
            {...rest}
          />
          {isPassword ? (
            <button
              type="button"
              tabIndex={-1}
              aria-label={revealed ? hideLabel : revealLabel}
              aria-pressed={revealed}
              data-testid={testId ? `${testId}-reveal` : undefined}
              onClick={() => setRevealed((value) => !value)}
              className={cn(
                'absolute inset-y-0 end-0 inline-flex w-11 items-center justify-center',
                'text-dg-text-muted hover:text-dg-text',
                focusRing,
              )}
            >
              {revealed ? <EyeOffIcon /> : <EyeIcon />}
            </button>
          ) : null}
        </div>
      )}
    </FieldShell>
  );
});

function EyeIcon(): React.ReactElement {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

function EyeOffIcon(): React.ReactElement {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M3 3l18 18M10.6 10.6A3 3 0 0 0 12 15a3 3 0 0 0 2.4-1.4M9.9 5.2A10.4 10.4 0 0 1 12 5c6.5 0 10 7 10 7a17.7 17.7 0 0 1-3.1 4.1M6.1 6.1A17.5 17.5 0 0 0 2 12s3.5 7 10 7c1.3 0 2.5-.3 3.6-.7"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export interface SelectProps extends Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'id'> {
  label: string;
  id?: string;
  description?: string;
  error?: string;
  labelHidden?: boolean;
  children: React.ReactNode;
}

/**
 * A native `<select>`. A custom listbox would be prettier and would also mean
 * reimplementing type-ahead, screen-reader semantics and the mobile picker — three
 * things the platform already gets right.
 */
export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { label, id, description, error, labelHidden, className, required, children, ...rest },
  ref,
) {
  const generatedId = React.useId();
  const selectId = id ?? generatedId;

  return (
    <FieldShell
      id={selectId}
      label={label}
      description={description}
      error={error}
      labelHidden={labelHidden}
      required={required}
    >
      {({ describedBy, invalid }) => (
        <select
          ref={ref}
          id={selectId}
          required={required}
          aria-describedby={describedBy}
          aria-invalid={invalid || undefined}
          className={cn(
            CONTROL_CLASSES,
            'appearance-none bg-[length:1.25rem] bg-[right_0.75rem_center] bg-no-repeat pr-10',
            invalid ? 'border-dg-danger' : 'border-dg-border-strong',
            className,
          )}
          {...rest}
        >
          {children}
        </select>
      )}
    </FieldShell>
  );
});
