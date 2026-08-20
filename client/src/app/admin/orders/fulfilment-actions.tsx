'use client';

import * as React from 'react';
import type { OrderStatus } from '@dheergayush/client-ts';

import { RowAction } from '../row-action';
import { dispatchOrderAction, updateOrderStatusAction } from '../admin-actions';

export function Advance({
  orderId,
  next,
}: {
  orderId: string;
  next: OrderStatus[];
}): React.ReactElement {
  return (
    <RowAction
      label="Move"
      pendingLabel="Moving…"
      testId={`advance-${orderId}`}
      choices={next.map((status) => ({ value: status, label: status.replace(/_/g, ' ') }))}
      note={{ placeholder: 'Note (optional)' }}
      run={({ choice, note }) => updateOrderStatusAction(orderId, choice as OrderStatus, note)}
    />
  );
}

/**
 * Books the shipment with whichever provider is configured.
 *
 * Offered on packed orders that have no AWB yet. With `ManualDeliveryProvider` — the
 * default until a courier account exists — this assigns an internal reference rather
 * than a real tracking number, which is why the orders table shows the partner name
 * next to it: an operator needs to know whether that string means anything to a courier.
 */
export function Dispatch({ orderId }: { orderId: string }): React.ReactElement {
  return (
    <RowAction
      label="Book shipment"
      pendingLabel="Booking…"
      testId={`dispatch-${orderId}`}
      run={() => dispatchOrderAction(orderId)}
    />
  );
}
