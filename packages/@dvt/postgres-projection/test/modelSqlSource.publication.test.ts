/** Prove published source isolation before any consuming operation. */
import {
  Type_Nullability,
  TypeSchema,
} from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { create } from '@bufbuild/protobuf';
import {
  DVT_SUBSTRAIT_PROFILE_REF_V1,
  DVT_SUBSTRAIT_SEMANTIC_DOCUMENT_SCHEMA_VERSION,
  DvtTransformAuthoringAuthorityV1Schema,
  decodeDvtSubstraitPlanV1,
  encodeDvtSubstraitPlanV1,
  type WorkspaceGraphAuthoringNode,
} from '@dvt/contracts';
import { deriveSubstraitSchemas } from '@dvt/substrait-analysis';
import { describe, expect, it } from 'vitest';

import { sourceFieldType } from '../src/postgresInputType.js';
import { inspectPostgresInstanceSource } from '../src/postgresInstanceSource.js';
import { projectSubstraitToPostgresSql } from '../src/relationalSql/project.js';
import { compileModelSqlSource } from '../src/sqlSource/compile.js';

import {
  firstRead,
  rootFields,
  modelSqlContext,
  sqlField,
  sqlSelect,
  sqlStar,
  sqlTarget,
} from './modelSqlSource.fixture.js';

function inspectClientInstance(
  metadata: Record<string, unknown>
): ReturnType<typeof inspectPostgresInstanceSource> {
  const { document } = compileModelSqlSource(sqlSelect([sqlTarget(sqlStar())]), modelSqlContext());
  const semanticDocument = {
    schemaVersion: DVT_SUBSTRAIT_SEMANTIC_DOCUMENT_SCHEMA_VERSION,
    profile: DVT_SUBSTRAIT_PROFILE_REF_V1,
    semanticPlan: encodeDvtSubstraitPlanV1(document.plan),
    sidecar: document.sidecar,
  };
  const model: WorkspaceGraphAuthoringNode = {
    id: 'model',
    name: 'clients',
    pluginId: 'dvt',
    kind: 'dvt:transform',
    role: 'transform',
    status: 'idle',
    tags: [],
    metadata: { transformAuthoring: { version: 'v1', mode: 'substrait', semanticDocument } },
  };
  const source: WorkspaceGraphAuthoringNode = {
    id: 'source',
    name: 'customers',
    pluginId: 'dvt.warehouse-source',
    kind: 'dvt:source',
    role: 'input',
    status: 'idle',
    tags: [],
    metadata: {
      schema: 'sales',
      tableName: 'customers',
      connectedSourceRef: {
        ...firstRead(document).binding.sourceRef,
        sourceObjectId: 'selected-table',
      },
      columns: [
        { name: 'client_id', type: 'text', nullable: false },
        { name: 'country', type: 'text', nullable: true },
      ],
      ...metadata,
    },
  };
  return inspectPostgresInstanceSource(model, source, { nodeId: source.id });
}

describe('Instance source publication', () => {
  it.each([
    [{ tableIdentifier: 'ClientLedger' }, 'sales."ClientLedger"'],
    [{}, 'sales.customers'],
  ] as const)('reads %j from the registered physical table', async (metadata, expected) => {
    const review = inspectClientInstance(metadata);
    expect(review.problem).toBeUndefined();
    const { semanticDocument } = DvtTransformAuthoringAuthorityV1Schema.parse(
      review.metadata?.['transformAuthoring']
    );
    const { sql, projection } = await projectSubstraitToPostgresSql({
      plan: decodeDvtSubstraitPlanV1(semanticDocument),
      sidecar: semanticDocument.sidecar,
    });
    expect(sql).toContain(`FROM ${expected}`);
    expect(projection.inputs[0]?.sourceRef.sourceObjectId).toBe('selected-table');
  });

  it.each(['', null])(
    'rejects invalid identifier %j instead of reading the alias',
    (tableIdentifier) => {
      const review = inspectClientInstance({ tableIdentifier });
      expect(review.problem).toBe('contract');
      expect(review.metadata).toBeUndefined();
    }
  );
});

describe('Model SQL source publication', () => {
  it('recovers the exact int4 type of a saved physical field', () => {
    const input = modelSqlContext().inputs[0]!;
    const columns = [
      ...input.columns,
      { id: 'customer_id', name: 'customer_id', type: sourceFieldType(null, false) },
    ];
    const old = compileModelSqlSource(sqlSelect([sqlTarget(sqlField('client_id'))]), {
      inputs: [{ ...input, columns }],
    }).document;
    const read = firstRead(old);
    const type = create(TypeSchema, {
      kind: { case: 'i32', value: { nullability: Type_Nullability.REQUIRED } },
    });
    const currentInput = {
      ...input,
      columns: [...input.columns, { ...columns[2]!, type }],
      retainedRead: read,
    };
    const { document } = compileModelSqlSource(
      sqlSelect([sqlTarget(sqlField('customer_id'))], undefined, {
        whereClause: { NullTest: { arg: sqlField('customer_id'), nulltesttype: 'IS_NOT_NULL' } },
      }),
      { currentDocument: old, inputs: [currentInput] }
    );
    const next = firstRead(document);
    const analysis = deriveSubstraitSchemas(document);
    expect(next.binding).toEqual(read.binding);
    expect(next.fields).toEqual(read.fields);
    expect(analysis.schemas.get(analysis.index.rootId)?.[0]?.type.kind).toMatchObject({
      case: 'i32',
      value: { nullability: Type_Nullability.REQUIRED },
    });
    expect(
      deriveSubstraitSchemas(old).schemas.get(read.binding.relationId)?.[2]?.type.kind.case
    ).toBe('unbound');
  });

  it('retains an exact Read while projecting only its published subset before filtering', () => {
    const context = modelSqlContext();
    const original = context.inputs[0]!;
    const current = compileModelSqlSource(sqlSelect([sqlTarget(sqlStar())]), context).document;
    const visible = {
      ...original,
      columns: [original.columns[1]!],
      source: {
        ...original.source,
        columns: original.columns,
      },
      retainedRead: firstRead(current),
    };
    const next = compileModelSqlSource(
      sqlSelect([sqlTarget(sqlField('country'))], undefined, {
        whereClause: { NullTest: { arg: sqlField('country'), nulltesttype: 'IS_NOT_NULL' } },
      }),
      { currentDocument: current, inputs: [visible] }
    ).document;
    const analysis = deriveSubstraitSchemas(next);
    const read = firstRead(next);
    const child = [...analysis.index.relations.values()].find((entry) =>
      entry.inputs.includes(read.binding.relationId)
    )!;
    expect(read.binding.relationId).toBe(firstRead(current).binding.relationId);
    expect(child.relation.relType.case).toBe('project');
    expect(child.fields.map((field) => field.displayName)).toEqual(['country']);
    expect(rootFields(next)[0]!.fieldId).toBe(rootFields(current)[1]!.fieldId);
    for (const query of [
      sqlSelect([sqlTarget(sqlField('client_id'))]),
      sqlSelect([sqlTarget(sqlField('country'))], undefined, {
        whereClause: { NullTest: { arg: sqlField('client_id'), nulltesttype: 'IS_NULL' } },
      }),
      sqlSelect([sqlTarget(sqlField('country'))], undefined, {
        sortClause: [{ SortBy: { node: sqlField('client_id') } }],
      }),
    ])
      expect(() =>
        compileModelSqlSource(query, { currentDocument: current, inputs: [visible] })
      ).toThrow();
    const altered = {
      ...visible,
      source: {
        ...visible.source,
        columns: original.columns.map((column) =>
          column.id === 'client_id' ? { ...column, type: sourceFieldType('bool', false) } : column
        ),
      },
    };
    expect(() =>
      compileModelSqlSource(sqlSelect([sqlTarget(sqlField('country'))]), {
        currentDocument: current,
        inputs: [altered],
      })
    ).toThrow(/publication/);
    expect(
      current.sidecar.relations.find((binding) => binding.relationId === read.binding.relationId)
    ).toEqual(read.binding);
  });
});
