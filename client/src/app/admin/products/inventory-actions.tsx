'use client';

import * as React from 'react';

import { RowAction } from '../row-action';
import { adjustStockAction, delistProductAction } from '../admin-actions';

/**
 * A signed stock adjustment with a required note.
 *
 * Signed rather than "set stock to N", deliberately. Setting an absolute number races
 * with a checkout committing stock in the same second and silently resurrects units
 * that have already been sold; `$inc` guarded on staying non-negative cannot.
 */
export function AdjustStock({ productId }: { productId: string }): React.ReactElement {
  return (
    <RowAction
      label="Apply"
      pendingLabel="Applying…"
      testId={`adjust-stock-${productId}`}
      numeric={{ placeholder: '+/-' }}
      note={{ placeholder: 'Reason (required)', required: true }}
      run={({ amount, note }) => adjustStockAction(productId, amount, note)}
    />
  );
}

/**
 * Delisting, not deletion — and the button says so.
 *
 * A product that has been ordered is referenced by every order containing it and every
 * invoice issued against them. A button labelled "Delete" next to something that cannot
 * be deleted is how an operator learns not to trust the labels.
 */
export function Delist({ productId }: { productId: string }): React.ReactElement {
  return (
    <RowAction
      label="Delist"
      pendingLabel="Delisting…"
      // Quiet, not solid red. Delisting happens a few times a year; adjusting stock
      // happens all day, and whichever button is loudest is the one the page is about.
      tone="quiet"
      testId={`delist-${productId}`}
      run={() => delistProductAction(productId)}
    />
  );
}
