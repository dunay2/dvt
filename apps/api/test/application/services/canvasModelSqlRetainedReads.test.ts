import { decodeDvtSubstraitPlanV1, encodeDvtSubstraitPlanV1 } from '@dvt/contracts';
import { postgresDecimalType } from '@dvt/postgres-projection';
import { deriveSubstraitSchemas } from '@dvt/substrait-analysis';
import { describe, expect, it } from 'vitest';

import {
  physicalModelSqlPublication,
  producerModelSqlPublication,
} from '../../../src/application/services/canvasModelSqlPublications.js';
import { bindModelSqlReadInputs } from '../../../src/application/services/canvasModelSqlReadInputs.js';

import { modelSqlHarness, sqlAuth, sqlTarget } from './canvasModelSql.fixtures.js';
import {
  proposeSql,
  retainedDbtHarness,
  retainModel,
} from './canvasModelSqlRetainedDbt.fixtures.js';

const siblingSql = 'SELECT p.order_id AS pedido FROM pedidos AS p';
const descriptor = new Map([['amount', { precision: 12, scale: 2 }]]);

describe('saved dbt producer Read in the Model SQL context', () => {
  it('reopens the stored sibling selection with current decimal evidence and keeps the original Read', async () => {
    const h = retainedDbtHarness();
    const legacy = await proposeSql(h, siblingSql);
    retainModel(h.target, legacy);
    const snapshot = JSON.stringify(h.record.draftPayload);
    h.file.describeOutput.mockResolvedValue(descriptor);
    const context = await h.query.execute(sqlTarget, sqlAuth);
    expect(context.inputs).toMatchObject([
      {
        nodeId: 'instance',
        sqlName: 'pedidos',
        columns: [
          { id: 'pedido-id', name: 'order_id', dataType: 'string' },
          { id: 'pedido-amount', name: 'amount', dataType: 'decimal', nullable: true },
        ],
      },
    ]);
    expect(JSON.stringify(h.record.draftPayload)).toBe(snapshot);
  });

  it('rejects a promised type that differs from the verified producer for the same FieldId', async () => {
    const h = retainedDbtHarness();
    const legacy = await proposeSql(h, siblingSql);
    const node = h.draft.nodes[0]!;
    h.file.describeOutput.mockResolvedValue(descriptor);
    const producer = (await h.file.resolver.resolve([node], sqlAuth)).get(node.id)!;
    const publication = producerModelSqlPublication(node, producer.document, producer.connection);
    const columns = publication.input.columns.map((column) =>
      column.id === 'pedido-amount' ? { ...column, type: postgresDecimalType(10, 2, true) } : column
    );
    expect(() =>
      bindModelSqlReadInputs(
        [{ ...publication, input: { ...publication.input, columns } }],
        [{ plan: decodeDvtSubstraitPlanV1(legacy), sidecar: legacy.sidecar }]
      )
    ).toThrow(/input_unavailable/);
  });

  it('rejects a change in an established decimal precision', async () => {
    const h = retainedDbtHarness();
    h.file.describeOutput.mockResolvedValue(descriptor);
    const known = await proposeSql(h, siblingSql);
    retainModel(h.target, known);
    h.file.describeOutput.mockResolvedValue(new Map([['amount', { precision: 13, scale: 2 }]]));
    await expect(h.query.execute(sqlTarget, sqlAuth)).rejects.toThrow(/type changed/);
  });

  it('rejects a nullable producer for a known required decimal in the saved Read', async () => {
    const h = retainedDbtHarness();
    h.file.describeOutput.mockResolvedValue(descriptor);
    const stored = await proposeSql(h, siblingSql);
    const plan = decodeDvtSubstraitPlanV1(stored);
    const { index } = deriveSubstraitSchemas({ plan, sidecar: stored.sidecar });
    const entry = [...index.relations.values()].find((item) => item.binding.producerRef != null)!;
    const relation = entry.relation.relType;
    if (relation.case !== 'read') throw new Error('Expected the saved producer Read.');
    relation.value.baseSchema!.struct!.types[1] = postgresDecimalType(12, 2, false);
    const semanticPlan = encodeDvtSubstraitPlanV1(plan);
    retainModel(h.target, {
      ...stored,
      semanticPlan,
      sidecar: { ...stored.sidecar, semanticPlanSha256: semanticPlan.sha256 },
    });
    await expect(h.query.execute(sqlTarget, sqlAuth)).rejects.toThrow(/type changed/);
  });
});

describe('saved physical Read in the Model SQL context', () => {
  it.each([
    ['integer', false],
    ['int4', true],
  ] as const)('compiles inspector SQL with a retained %s field', async (type, nullable) => {
    const h = modelSqlHarness();
    const node = h.draft.nodes.find((candidate) => candidate.id === 'source-client')!;
    const target = h.draft.nodes.find((candidate) => candidate.id === sqlTarget.transformNodeId)!;
    node.metadata = {
      ...node.metadata,
      columns: [
        { name: 'client_id', type: 'text', nullable: false },
        { name: 'customer_id', type: 'unknown', nullable },
      ],
    };
    const legacy = await proposeSql(h, 'SELECT client_id FROM client');
    retainModel(target, legacy);
    node.metadata.columns = [
      { name: 'client_id', type: 'text', nullable: false },
      { name: 'customer_id', type, nullable },
    ];
    const snapshot = JSON.stringify(h.record.draftPayload);
    const context = await h.query.execute(sqlTarget, sqlAuth);
    expect(context.inputs.find((input) => input.name === 'client')?.columns).toContainEqual({
      id: 'customer_id',
      name: 'customer_id',
      dataType: 'i32',
      nullable,
    });
    expect(context.sql).toEqual(expect.any(String));
    const proposed = await proposeSql(h, context.sql!);
    const analyze = (document: typeof legacy) =>
      deriveSubstraitSchemas({
        plan: decodeDvtSubstraitPlanV1(document),
        sidecar: document.sidecar,
      });
    const retainedRead = legacy.sidecar.relations.find((relation) => relation.sourceRef != null)!;
    const typed = analyze(proposed).schemas.get(retainedRead.relationId)?.[1]?.type;
    expect(typed?.kind.case).toBe('i32');
    expect(JSON.stringify(h.record.draftPayload)).toBe(snapshot);
  });

  it('rejects a promised type that conflicts with the catalog even if the stored physical type still matches', async () => {
    const h = modelSqlHarness();
    const legacy = await proposeSql(h, 'SELECT country FROM client');
    const current = physicalModelSqlPublication(
      h.draft.nodes.find((node) => node.id === 'source-client')!
    );
    const columns = current.input.columns.map((column) =>
      column.name === 'country' ? { ...column, type: postgresDecimalType(12, 2, true) } : column
    );
    const saved = { plan: decodeDvtSubstraitPlanV1(legacy), sidecar: legacy.sidecar };
    expect(() =>
      bindModelSqlReadInputs([{ ...current, input: { ...current.input, columns } }], [saved])
    ).toThrow(/input_unavailable/);
  });
});
