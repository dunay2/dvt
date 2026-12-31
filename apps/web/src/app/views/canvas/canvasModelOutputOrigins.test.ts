import { describe, expect, it } from 'vitest';
import type { CanvasRelationalTreeNode } from './canvasRelationalTreeProjection';
import { modelOutputOrigins } from './canvasModelOutputOrigins';

function read(id: string): CanvasRelationalTreeNode {
  return {
    locator: id,
    relationId: id,
    displayName: 'a',
    sourceRef: null,
    physicalSource: { name: 'orders', qualifiedName: 'sales.orders' },
    operator: 'read',
    substraitKind: 'read',
    expressionRefs: [],
    decorations: [],
    children: [],
    output: {
      fields: [
        {
          fieldId: id + '-pk',
          outputOrdinal: 0,
          displayName: 'id',
          sourceFieldId: null,
          operandFieldIds: [],
        },
      ],
    },
  };
}
const selfJoin: CanvasRelationalTreeNode = {
  ...read('join'),
  operator: 'join',
  substraitKind: 'join',
  children: [
    { role: 'left', ordinal: 0, node: read('first') },
    { role: 'right', ordinal: 1, node: read('second') },
  ],
};

describe('model output value origins', () => {
  it('distinguishes source instances by field identity and keeps query order', () => {
    const result = modelOutputOrigins(selfJoin, ['second-pk', 'first-pk', 'second-pk']);
    expect(result.unresolved).toBe(0);
    expect(result.origins).toEqual([
      { relationId: 'second', ordinal: 3, source: 'sales.orders', alias: 'a', column: 'id' },
      { relationId: 'first', ordinal: 2, source: 'sales.orders', alias: 'a', column: 'id' },
    ]);
  });
  it('does not infer dependency from the join field or a matching alias', () => {
    expect(modelOutputOrigins(selfJoin, ['join-pk', 'id'])).toEqual({ origins: [], unresolved: 2 });
    expect(modelOutputOrigins(selfJoin, [])).toEqual({ origins: [], unresolved: 0 });
  });
  it('keeps proven origins when another binding is unresolved or not available', () => {
    const result = modelOutputOrigins(selfJoin, ['second-pk', 'missing']);
    expect(result.unresolved).toBe(1);
    expect(result.origins).toHaveLength(1);
    expect(modelOutputOrigins({ ...read('first'), rowUnavailable: true }, ['first-pk'])).toEqual({
      origins: [],
      unresolved: 1,
    });
  });
  it('does not pick an arbitrary producer when field identities collide', () => {
    const duplicate = { ...read('other'), output: read('first').output };
    const children = selfJoin.children.map((entry) =>
      entry.ordinal === 0 ? entry : { ...entry, node: duplicate }
    );
    expect(modelOutputOrigins({ ...selfJoin, children }, ['first-pk'])).toEqual({
      origins: [],
      unresolved: 1,
    });
  });
});
