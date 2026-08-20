import * as React from 'react';

import { cn } from '../utils/cn';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  /**
   * `raised` for content on the page surface, `flat` inside an already-raised area,
   * `glass` for a translucent panel over the ambient background field.
   *
   * `glass` is the default surface of the redesigned UI, but it is **not** the default
   * here: a glass panel inside another glass panel compounds the blur into mud, and the
   * dense admin tables read better on a solid surface. Opting in keeps that a decision
   * rather than an accident.
   */
  tone?: 'raised' | 'flat' | 'glass';
}

export function Card({
  tone = 'raised',
  className,
  children,
  ...rest
}: CardProps): React.ReactElement {
  return (
    <div
      className={cn(
        // `dg-glass` carries its own border, radius and blur — including the opaque
        // fallback for browsers without `backdrop-filter`, which is why the glass case
        // does not add a border of its own here.
        tone === 'glass'
          ? 'dg-glass dg-glow-hover dg-interactive'
          : cn(
              'rounded-lg border border-dg-border dg-interactive',
              tone === 'raised'
                ? 'bg-dg-surface-raised shadow-[var(--dg-shadow-sm)] hover:shadow-[var(--dg-shadow-md)]'
                : 'bg-dg-surface-sunken',
            ),
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
}

export function CardHeader({
  className,
  children,
  ...rest
}: React.HTMLAttributes<HTMLDivElement>): React.ReactElement {
  return (
    <div
      className={cn('flex flex-col gap-1 border-b border-dg-border-subtle p-4', className)}
      {...rest}
    >
      {children}
    </div>
  );
}

export interface CardTitleProps extends React.HTMLAttributes<HTMLHeadingElement> {
  /**
   * Required rather than defaulted to `h3`. A card can appear at any depth, and a
   * hardcoded level is how a page ends up with h2 → h4 heading order, which is an
   * axe violation and genuinely disorienting on a screen reader.
   */
  as: 'h2' | 'h3' | 'h4' | 'h5';
}

export function CardTitle({
  as: Heading,
  className,
  children,
  ...rest
}: CardTitleProps): React.ReactElement {
  return (
    <Heading className={cn('font-display text-xl text-dg-text', className)} {...rest}>
      {children}
    </Heading>
  );
}

export function CardBody({
  className,
  children,
  ...rest
}: React.HTMLAttributes<HTMLDivElement>): React.ReactElement {
  return (
    <div className={cn('p-4', className)} {...rest}>
      {children}
    </div>
  );
}

export function CardFooter({
  className,
  children,
  ...rest
}: React.HTMLAttributes<HTMLDivElement>): React.ReactElement {
  return (
    <div
      className={cn(
        'flex items-center gap-2 border-t border-dg-border-subtle p-4',
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
}
