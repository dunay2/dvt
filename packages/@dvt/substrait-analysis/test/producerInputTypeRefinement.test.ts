import {
  TypeSchema,
  Type_Nullability,
  type Type,
} from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { create } from '@bufbuild/protobuf';
import { describe, expect, it } from 'vitest';

import type { SubstraitDocument } from '../src/document.js';
import { createExternalProducerSignature } from '../src/externalProducerSignature.js';
import { createProducerInput, resolveProducerInput } from '../src/producerInput.js';
import type { IndexedRelation } from '../src/relationIndex.js';

const decimal = create(TypeSchema, {
  kind: {
    case: 'decimal',
    value: {
      precision: 12,
      scale: 2,
      nullability: Type_Nullability.NULLABLE,
    },
  },
});
const unknown = create(TypeSchema, { kind: { case: 'unbound', value: {} } });
function producer(type: Type, fieldId = 'amount'): SubstraitDocument {
  return createExternalProducerSignature({
    relationId: 'published',
    names: ['orders'],
    fields: [{ fieldId, name: 'amount', type }],
  });
}
function read(type: Type): IndexedRelation {
  const input = createProducerInput(
    { nodeId: 'orders', name: 'orders', document: producer(type) },
    1
  );
  return { ...input, binding: input.binding } as IndexedRelation;
}

describe('producer field type refinement', () => {
  it('recovers the published decimal for an unknown legacy Read without changing its stored schema', () => {
    const entry = read(unknown);
    const resolved = resolveProducerInput(entry, producer(decimal));
    expect(resolved.fields[0]?.fieldId).toBe('amount');
    expect(resolved.types).toEqual([decimal]);
    expect(
      entry.relation.relType.case === 'read' &&
        entry.relation.relType.value.baseSchema?.struct?.types[0]?.kind.case
    ).toBe('unbound');
  });
  it('retains an unknown field and rejects its change to text', () => {
    const text = create(TypeSchema, { kind: { case: 'string', value: {} } });
    const entry = read(unknown);
    expect(resolveProducerInput(entry, producer(unknown)).fields[0]?.fieldId).toBe('amount');
    expect(() => resolveProducerInput(entry, producer(text))).toThrow(/type changed/);
  });
  it('rejects a change in known precision and a removed field identity', () => {
    const other = create(TypeSchema, {
      kind: {
        case: 'decimal',
        value: {
          precision: 14,
          scale: 2,
          nullability: Type_Nullability.NULLABLE,
        },
      },
    });
    expect(() => resolveProducerInput(read(decimal), producer(other))).toThrow(/type changed/);
    expect(() => resolveProducerInput(read(unknown), producer(decimal, 'different-id'))).toThrow(
      /removed/
    );
    expect(() => resolveProducerInput(read(decimal), producer(unknown))).toThrow(/type changed/);
  });
});
