import * as React from 'react';

import { cn } from '../utils/cn';

export interface TableColumn<Row> {
  key: string;
  header: string;
  /** Right-align numeric columns — money and counts read wrong left-aligned. */
  align?: 'start' | 'end';
  render: (row: Row) => React.ReactNode;
}

export interface TableProps<Row> {
  /**
   * Describes the table for screen readers and labels the scroll region. Required:
   * a horizontally scrollable container is keyboard focusable, and a focusable
   * element with no accessible name is an axe violation.
   */
  caption: string;
  /** Hide the caption visually while keeping it for assistive technology. */
  captionHidden?: boolean;
  columns: Array<TableColumn<Row>>;
  rows: Row[];
  rowKey: (row: Row, index: number) => string;
  emptyMessage?: string;
  className?: string;
}

/**
 * A real `<table>` — clinical and admin screens are dense and data-shaped, and a grid
 * of divs loses row/column navigation entirely for a screen reader user.
 */
export function Table<Row>({
  caption,
  captionHidden = false,
  columns,
  rows,
  rowKey,
  emptyMessage = 'Nothing to show yet.',
  className,
}: TableProps<Row>): React.ReactElement {
  return (
    <div
      // Focusable so the table can be scrolled from the keyboard, labelled so that
      // focus stop announces what it is.
      role="region"
      aria-label={caption}
      tabIndex={0}
      className={cn(
        'overflow-x-auto rounded-lg border border-dg-border bg-dg-surface-raised',
        'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2',
        'focus-visible:outline-dg-border-focus',
        className,
      )}
    >
      <table className="w-full border-collapse text-left text-sm">
        <caption
          className={
            captionHidden
              ? 'absolute h-px w-px overflow-hidden whitespace-nowrap [clip:rect(0,0,0,0)]'
              : 'p-4 text-left text-sm text-dg-text-muted'
          }
        >
          {caption}
        </caption>

        <thead>
          <tr className="border-b border-dg-border">
            {columns.map((column) => (
              <th
                key={column.key}
                scope="col"
                className={cn(
                  'px-4 py-3 font-semibold text-dg-text',
                  column.align === 'end' ? 'text-right' : 'text-left',
                )}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>

        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="px-4 py-8 text-center text-dg-text-muted">
                {emptyMessage}
              </td>
            </tr>
          ) : (
            rows.map((row, index) => (
              <tr
                key={rowKey(row, index)}
                className="border-b border-dg-border-subtle last:border-b-0"
              >
                {columns.map((column) => (
                  <td
                    key={column.key}
                    className={cn(
                      'px-4 py-3 text-dg-text',
                      column.align === 'end' ? 'text-right tabular-nums' : 'text-left',
                    )}
                  >
                    {column.render(row)}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
