/** A flat publication can expose a scalar beside an unpublished nested producer field. */
import {
  TypeSchema,
  Type_Nullability,
} from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { create } from '@bufbuild/protobuf';
import { createExternalProducerSignature } from '@dvt/substrait-analysis';
import { expect, it } from 'vitest';

import { pgRangeVar } from '../src/postgresAst.js';
import { sourceFieldType } from '../src/postgresInputType.js';
import { compileModelSqlSource } from '../src/sqlSource/compile.js';
import type { ModelSqlSourceInput } from '../src/sqlSource/context.js';

import { firstRead, sqlField, sqlSelect, sqlTarget } from './modelSqlSource.fixture.js';
import { refreshDigest } from './relationIdentityFixtures.js';

function publishedScalar(): ModelSqlSourceInput {
  const text = sourceFieldType('string', true);
  const document = createExternalProducerSignature({
    relationId: 'relation',
    names: ['producer'],
    fields: [
      { fieldId: 'parent', name: 'parent', type: text },
      { fieldId: 'out', name: 'visible', type: text },
    ],
  });
  const root = document.plan.relations[0]!.relType;
  if (root.case !== 'root' || root.value.input?.relType.case !== 'read')
    throw new Error('Expected the external producer Read fixture');
  const schema = root.value.input.relType.value.baseSchema!;
  schema.struct!.types[0] = create(TypeSchema, {
    kind: { case: 'struct', value: { types: [text], nullability: Type_Nullability.NULLABLE } },
  });
  schema.names = ['parent', 'hidden', 'visible'];
  root.value.names = [...schema.names];
  document.sidecar.fields.push({
    fieldId: 'child',
    parentFieldId: 'parent',
    displayName: 'hidden',
    relationId: 'relation',
    outputOrdinal: 0,
  });
  refreshDigest(document);
  return {
    nodeId: 'producer',
    sqlName: 'producer',
    columns: [{ id: 'out', name: 'visible', type: text }],
    source: { producer: { nodeId: 'producer', document } },
  };
}

function selectField(name: string): ReturnType<typeof compileModelSqlSource> {
  const query = sqlSelect([sqlTarget(sqlField(name))], [pgRangeVar({ table: 'producer' })]);
  return compileModelSqlSource(query, { inputs: [publishedScalar()] });
}

it('preserves the published root identity when a nested sibling precedes it', () => {
  const result = selectField('visible');
  const read = firstRead(result.document);
  expect(read.fields).toEqual([
    expect.objectContaining({ displayName: 'visible', outputOrdinal: 0 }),
  ]);
  expect(read.binding.producerRef!.fields).toEqual([
    { fieldId: read.fields[0]!.fieldId, producerFieldId: 'out' },
  ]);
  expect(result.inputAdditions).toEqual([{ nodeId: 'producer', columnId: 'out' }]);
});

it('keeps the unpublished nested child outside the SQL scope', () => {
  expect(() => selectField('hidden')).toThrow(expect.objectContaining({ code: 'unknown_column' }));
});
