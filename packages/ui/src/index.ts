/**
 * @dheergayush/ui — the shared React kit for the patient, doctor and admin portals.
 *
 * Every screen in the product inherits from these primitives, so three rules hold
 * throughout and are checked by `e2e/phase-02.spec.ts` against a real browser:
 *
 *   - Colour, spacing and type come from `@dheergayush/tokens`. No raw hex.
 *   - Every interactive element is at least 44px and shows a visible focus ring.
 *   - The gallery passes an axe scan with zero violations.
 *
 * This is a source-only package. The consuming Next app transpiles it, which is what
 * keeps the `'use client'` directives on Dialog and Toast intact.
 */

export {
  Button,
  buttonClasses,
  type ButtonProps,
  type ButtonSize,
  type ButtonVariant,
} from './components/button';
export { Badge, type BadgeProps, type BadgeTone } from './components/badge';
export {
  Card,
  CardBody,
  CardFooter,
  CardHeader,
  CardTitle,
  type CardProps,
  type CardTitleProps,
} from './components/card';
export { Dialog, type DialogProps } from './components/dialog';
export {
  FieldShell,
  Input,
  Select,
  type FieldShellProps,
  type InputProps,
  type SelectProps,
} from './components/input';
export { Spinner, type SpinnerProps } from './components/spinner';
export { Table, type TableColumn, type TableProps } from './components/table';
export {
  Toast,
  ToastProvider,
  ToastViewport,
  useToast,
  type ToastMessage,
  type ToastProps,
  type ToastTone,
} from './components/toast';
export { VisuallyHidden } from './components/visually-hidden';

export { cn, focusRing, touchTarget } from './utils/cn';

/** Re-exported so a consumer needs one import for tokens-aware UI work. */
export { palette, semantic, spacing, typography } from '@dheergayush/tokens';
export type { PaletteToken, ScaleStop, SemanticToken } from '@dheergayush/tokens';
