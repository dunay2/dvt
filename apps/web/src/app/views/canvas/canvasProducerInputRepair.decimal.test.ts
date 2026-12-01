import { TypeSchema, type Type } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { create } from '@bufbuild/protobuf';
import {
  createExternalProducerSignature,
  createProducerInput,
  type SubstraitDocument,
} from '@dvt/substrait-analysis';
import { describe, expect, it } from 'vitest';

import { repairCanvasProducerInput } from './canvasProducerInputRepair';
import { createSourceDocument } from './canvasSourceDocument';

const unknown = create(TypeSchema, { kind: { case: 'unbound', value: {} } });
const text = create(TypeSchema, { kind: { case: 'string', value: {} } });
const decimal = create(TypeSchema, {
  kind: { case: 'decimal', value: { precision: 12, scale: 2 } },
});

function publication(fields: readonly { fieldId: string; type: Type }[]): SubstraitDocument {
  return createExternalProducerSignature({
    relationId: 'published',
    names: ['orders'],
    fields: fields.map((field) => ({ ...field, name: field.fieldId })),
  });
}

function consumer(fields: readonly { fieldId: string; type: Type }[]): SubstraitDocument {
  const input = createProducerInput(
    { nodeId: 'orders', name: 'Orders', document: publication(fields) },
    1
  );
  return createSourceDocument([input], input);
}

function repair(
  document: SubstraitDocument,
  producerDocument: SubstraitDocument
): SubstraitDocument {
  return repairCanvasProducerInput(document, {
    producerNodeId: 'orders',
    previousFieldId: 'previous',
    replacementFieldId: 'replacement',
    producerDocument,
  });
}

describe('decimal type recovery during explicit field repair', () => {
  it('rejects a decimal from another field identity without mutating either document', () => {
    const retained = consumer([{ fieldId: 'previous', type: unknown }]);
    const current = publication([{ fieldId: 'replacement', type: decimal }]);
    const before = structuredClone([retained, current]);
    expect(() => repair(retained, current)).toThrow(/type changed/);
    expect([retained, current]).toEqual(before);
  });

  it('repairs a matching text field alongside a recovered decimal with its original identity', () => {
    const retained = consumer([
      { fieldId: 'previous', type: text },
      { fieldId: 'amount', type: unknown },
    ]);
    const current = publication([
      { fieldId: 'replacement', type: text },
      { fieldId: 'amount', type: decimal },
    ]);
    const before = structuredClone([retained, current]);
    const repaired = repair(retained, current);
    const fields = repaired.sidecar.relations[0]!.producerRef!.fields;
    expect(fields.map((field) => field.producerFieldId)).toEqual(['replacement', 'amount']);
    expect(repaired.plan).toBe(retained.plan);
    expect([retained, current]).toEqual(before);
  });
});
