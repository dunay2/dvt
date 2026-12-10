/** Recover producer metadata through compilation without changing retained authority. */
import {
  TypeSchema,
  Type_Nullability,
  type Type,
} from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { create } from '@bufbuild/protobuf';
import { allocateDvtFieldId, allocateDvtRelationId } from '@dvt/contracts';
import { createExternalProducerSignature, deriveSubstraitSchemas } from '@dvt/substrait-analysis';
import { describe, expect, it } from 'vitest';

import { pgRangeVar } from '../src/postgresAst.js';
import { sourceFieldType } from '../src/postgresInputType.js';
import { compileModelSqlSource } from '../src/sqlSource/compile.js';
import type { ModelSqlSourceContext, ModelSqlSourceInput } from '../src/sqlSource/context.js';

import {
  firstRead,
  modelSqlContext,
  sqlField,
  sqlSelect,
  sqlTarget,
} from './modelSqlSource.fixture.js';

const orderId = allocateDvtFieldId();
const amountId = allocateDvtFieldId();
const relationId = allocateDvtRelationId();
const unknown = create(TypeSchema, { kind: { case: 'unbound', value: {} } });
function decimal(precision = 12, nullable = true): Type {
  return create(TypeSchema, {
    kind: {
      case: 'decimal',
      value: {
        precision,
        scale: 2,
        nullability: nullable ? Type_Nullability.NULLABLE : Type_Nullability.REQUIRED,
      },
    },
  });
}
function publishedInput(type: Type): ModelSqlSourceInput {
  const fields = [
    { fieldId: orderId, name: 'order_id', type: sourceFieldType('string', false) },
    { fieldId: amountId, name: 'amount', type },
  ];
  return {
    nodeId: 'published-orders',
    sqlName: 'pedidos',
    columns: fields.map(({ fieldId, ...field }) => ({ id: fieldId, ...field })),
    source: {
      producer: {
        nodeId: 'published-orders',
        document: createExternalProducerSignature({
          relationId,
          names: ['orders'],
          fields,
        }),
      },
    },
  };
}
function selection(name: string): ReturnType<typeof sqlSelect> {
  return sqlSelect([sqlTarget(sqlField(name))], [pgRangeVar({ table: 'pedidos' })]);
}
function retainedContext(before: Type, after: Type): ModelSqlSourceContext {
  const currentDocument = compileModelSqlSource(selection('order_id'), {
    inputs: [publishedInput(before)],
  }).document;
  return {
    currentDocument,
    inputs: [{ ...publishedInput(after), retainedRead: firstRead(currentDocument) }],
  };
}

describe('retained producer decimal compilation', () => {
  it.each(['order_id', 'amount'])(
    'recovers all Read types when selecting %s and keeps the saved document intact',
    (name) => {
      const context = retainedContext(unknown, decimal());
      const before = globalThis.structuredClone(context);
      const next = compileModelSqlSource(selection(name), context).document;
      const read = firstRead(next);
      const schema = deriveSubstraitSchemas(next).schemas.get(read.binding.relationId)!;
      expect(schema[1]!.type).toEqual(decimal());
      expect(read.binding.relationId).toBe(context.inputs[0]!.retainedRead!.binding.relationId);
      expect(read.binding.producerRef!.fields.map((field) => field.producerFieldId)).toEqual([
        orderId,
        amountId,
      ]);
      expect(context).toEqual(before);
    }
  );

  it('rejects forged visible types even when the stored Read was unknown', () => {
    const context = retainedContext(unknown, decimal());
    const input = context.inputs[0]!;
    const forged = {
      ...input,
      columns: input.columns.map((column) =>
        column.id === amountId ? { ...column, type: decimal(14) } : column
      ),
    };
    expect(() =>
      compileModelSqlSource(selection('order_id'), { ...context, inputs: [forged] })
    ).toThrow();
  });

  it.each([decimal(14), decimal(12, false)])(
    'rejects a known producer type change, including an unused sibling',
    (type) => {
      const context = retainedContext(decimal(), type);
      expect(() => compileModelSqlSource(selection('order_id'), context)).toThrow();
    }
  );

  it('recovers missing physical Read types and rejects changes to known types', () => {
    const physical = modelSqlContext().inputs[1]!;
    const input = {
      ...physical,
      columns: physical.columns.map((column) =>
        column.name === 'amount' ? { ...column, type: unknown } : column
      ),
    };
    const query = sqlSelect([sqlTarget(sqlField('order_id'))], [pgRangeVar({ table: 'orders' })]);
    const currentDocument = compileModelSqlSource(query, { inputs: [input] }).document;
    const current = {
      ...input,
      retainedRead: firstRead(currentDocument),
      columns: input.columns.map((column) =>
        column.name === 'amount' ? { ...column, type: decimal() } : column
      ),
    };
    const recovered = compileModelSqlSource(query, { currentDocument, inputs: [current] }).document;
    const retainedRead = firstRead(recovered);
    const schema = deriveSubstraitSchemas(recovered).schemas.get(retainedRead.binding.relationId)!;
    const amount = retainedRead.fields.find((field) => field.displayName === 'amount')!;
    expect(schema[amount.outputOrdinal]!.type).toEqual(decimal());
    const changed = {
      ...current,
      retainedRead,
      columns: current.columns.map((column) =>
        column.name === 'amount' ? { ...column, type: decimal(14) } : column
      ),
    };
    expect(() =>
      compileModelSqlSource(query, { currentDocument: recovered, inputs: [changed] })
    ).toThrow();
  });
});
