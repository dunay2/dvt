import { describe, expect, it } from 'vitest';

import { reorderCanvasIds } from '../canvas/reorderCanvasIds';
import { reconcileCanvasInspectorListOrder } from './useCanvasInspectorListOrder';

describe('Canvas Inspector list order', () => {
  it('drops stale and duplicate identities and appends new identities canonically', () => {
    expect(
      reconcileCanvasInspectorListOrder(
        ['stale', 'amount', 'amount', 42],
        ['order_id', 'customer', 'amount', 'created_at']
      )
    ).toEqual(['amount', 'order_id', 'customer', 'created_at']);
  });

  it('moves one identity without dropping the other records', () => {
    expect(
      reorderCanvasIds(['order_id', 'customer', 'amount'], 'amount', 'order_id', 'before')
    ).toEqual(['amount', 'order_id', 'customer']);
  });

  it('moves after the target without changing the original order', () => {
    const ids = ['order_id', 'customer', 'amount'];
    expect(reorderCanvasIds(ids, 'order_id', 'amount', 'after')).toEqual([
      'customer',
      'amount',
      'order_id',
    ]);
    expect(ids).toEqual(['order_id', 'customer', 'amount']);
  });

  it('keeps the order when a drag refers to a stale or identical identity', () => {
    const ids = ['order_id', 'customer'];
    expect(reorderCanvasIds(ids, 'stale', 'customer', 'before')).toEqual(ids);
    expect(reorderCanvasIds(ids, 'customer', 'stale', 'after')).toEqual(ids);
    expect(reorderCanvasIds(ids, 'customer', 'customer', 'after')).toEqual(ids);
  });
});
