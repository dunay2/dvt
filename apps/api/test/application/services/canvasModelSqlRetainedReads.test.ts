import type { Expression } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import {
  decodeDvtSubstraitPlanV1,
  encodeDvtSubstraitPlanV1,
  type DvtSubstraitSemanticDocumentV1,
} from '@dvt/contracts';
import { postgresDecimalType, sourceFieldType } from '@dvt/postgres-projection';
import { deriveSubstraitSchemas } from '@dvt/substrait-analysis';
import { describe, expect, it } from 'vitest';

import {
  physicalModelSqlPublication,
  producerModelSqlPublication,
} from '../../../src/application/services/canvasModelSqlPublications.js';
import { bindModelSqlReadInputs } from '../../../src/application/services/canvasModelSqlReadInputs.js';
import { CompileCanvasModelSqlQuery } from '../../../src/application/services/compileCanvasModelSqlQuery.js';

import { modelSqlHarness, sqlAuth, sqlTarget } from './canvasModelSql.fixtures.js';
import {
  proposeSql,
  retainedDbtHarness,
  retainModel,
} from './canvasModelSqlRetainedDbt.fixtures.js';

const siblingSql = 'SELECT p.order_id AS pedido FROM pedidos AS p';
const descriptor = new Map([
  ['order_id', 'text'],
  ['amount', 'numeric(12,2)'],
]);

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
          { id: 'pedido-id', name: 'order_id', dataType: 'text' },
          { id: 'pedido-amount', name: 'amount', dataType: 'numeric(12,2)', nullable: true },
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
    h.file.describeOutput.mockResolvedValue(
      new Map([
        ['order_id', 'text'],
        ['amount', 'numeric(13,2)'],
      ])
    );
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

function withOpaqueCountry(
  document: DvtSubstraitSemanticDocumentV1
): DvtSubstraitSemanticDocumentV1 {
  const plan = decodeDvtSubstraitPlanV1(document);
  const { sidecar } = document;
  const { index } = deriveSubstraitSchemas({ plan, sidecar });
  const read = [...index.relations.values()].find(
    (entry) => entry.relation.relType.case === 'read'
  );
  if (read?.relation.relType.case !== 'read') throw new Error('Expected the physical Source read.');
  const schema = read.relation.relType.value.baseSchema!;
  schema.struct!.types[schema.names.indexOf('country')] = sourceFieldType(null, true);
  const semanticPlan = encodeDvtSubstraitPlanV1(plan);
  return {
    ...document,
    semanticPlan,
    sidecar: { ...sidecar, semanticPlanSha256: semanticPlan.sha256 },
  };
}

describe('reapplying a saved SQL join', () => {
  const join =
    'SELECT c.country, o.order_id FROM client c JOIN orders o ON c.client_id = o.client_id';

  async function saved(sql = join): Promise<{
    harness: ReturnType<typeof modelSqlHarness>;
    document: DvtSubstraitSemanticDocumentV1;
  }> {
    const harness = modelSqlHarness();
    const document = await proposeSql(harness, sql);
    const target = harness.draft.nodes.find((node) => node.id === sqlTarget.transformNodeId)!;
    retainModel(target, document);
    return { harness, document };
  }

  it('binds only the physical input when a saved JOIN also reads literal versions', async () => {
    const sql = `WITH versions(key,tag) AS (SELECT 'a','A' UNION ALL SELECT 'b','B')
     SELECT c.country, v.tag FROM client c JOIN versions v ON c.client_id=v.key`;
    const { harness, document } = await saved(sql);
    const reopened = await harness.query.execute(sqlTarget, sqlAuth);
    expect(reopened.sql).toContain('JOIN');
    expect(reopened.sql).toMatch(/\bUNION\s+ALL\b/);
    expect(document.sidecar.relations.filter((r) => r.sourceRef != null)).toHaveLength(1);
    const rebound = await proposeSql(harness, reopened.sql!);
    expect(rebound.sidecar.relations.filter((r) => r.sourceRef != null)).toEqual(
      document.sidecar.relations.filter((r) => r.sourceRef != null)
    );
  });

  it('keeps the entire current document for a reformatted authorized projection', async () => {
    const { harness, document } = await saved();
    const { sql } = await harness.query.execute(sqlTarget, sqlAuth);
    expect(sql).toContain('JOIN');
    const before = JSON.stringify(harness.record.draftPayload);
    const formatted = '/* ventas */\n' + sql!.replace('JOIN', '\njoin  ') + '  -- listo';
    expect(await proposeSql(harness, formatted)).toEqual(document);
    expect(JSON.stringify(harness.record.draftPayload)).toEqual(before);
  });

  it.each([
    [
      'local aliases',
      'SELECT a.country, b.order_id FROM client a JOIN orders b ON a.client_id = b.client_id',
    ],
    ['adjacent direct projection', 'SELECT q.country, q.order_id FROM (' + join + ') AS q'],
  ])('preserves canonical identities for %s', async (_name, sql) => {
    const { harness, document } = await saved();
    const candidate = await proposeSql(harness, sql);
    expect(candidate.semanticPlan).toEqual(document.semanticPlan);
    expect(candidate.sidecar).toEqual(document.sidecar);
  });

  it('retains the two direct output ids in a new order without discarding the JOIN', async () => {
    const { harness, document } = await saved();
    const edited = await proposeSql(
      harness,
      join.replace('c.country, o.order_id', 'o.order_id, c.country')
    );
    expect(edited.semanticPlan.sha256).not.toEqual(document.semanticPlan.sha256);
    const outputs = (doc: DvtSubstraitSemanticDocumentV1): string[] =>
      doc.sidecar.fields.slice(-2).map((field) => field.fieldId);
    expect(outputs(edited)).toEqual(outputs(document).reverse());
    const condition = (doc: DvtSubstraitSemanticDocumentV1): Expression | undefined => {
      const { index } = deriveSubstraitSchemas({
        plan: decodeDvtSubstraitPlanV1(doc),
        sidecar: doc.sidecar,
      });
      const joinRel = [...index.relations.values()]
        .map((item) => item.relation.relType)
        .find((type) => type.case === 'join');
      if (!joinRel || joinRel.case !== 'join') throw new Error('Missing JOIN');
      return joinRel.value.expression;
    };
    expect(condition(edited)).toBeDefined();
    expect(condition(edited)).toEqual(condition(document));
  });

  it('keeps new filter literals and output labels even with matching column types', async () => {
    const predicate = join + " WHERE c.country = 'ES'";
    const { harness, document } = await saved(predicate);
    for (const sql of [
      predicate.replace("'ES'", "'FR'"),
      predicate.replace('c.country,', 'c.country AS pais,'),
    ]) {
      const edited = await proposeSql(harness, sql);
      expect(edited.semanticPlan.sha256).not.toEqual(document.semanticPlan.sha256);
    }
  });

  it('does not infer unchanged direct outputs from ambiguous origins', async () => {
    const duplicated =
      'SELECT a.country AS first_country, a.country AS second_country FROM client a';
    const { harness, document } = await saved(duplicated);
    const edited = await proposeSql(
      harness,
      duplicated.replaceAll('a.', 'b.').replace('client a', 'client b')
    );
    expect(edited.semanticPlan).toEqual(document.semanticPlan);
    expect(edited.sidecar).not.toEqual(document.sidecar);
  });
});

describe('saved physical Read in the Model SQL context', () => {
  it('reapplies the emitted JOIN with its exact saved document and no new bindings', async () => {
    const h = modelSqlHarness();
    const sql =
      'SELECT c.country, o.order_id FROM client c JOIN orders o ON c.client_id = o.client_id';
    const document = await proposeSql(h, sql);
    const transform = h.draft.nodes.find((node) => node.id === sqlTarget.transformNodeId)!;
    retainModel(transform, document);

    const context = await h.query.execute(sqlTarget, sqlAuth);
    expect(context.sql).toContain('JOIN');
    const result = await new CompileCanvasModelSqlQuery(h.query).execute(
      {
        ...sqlTarget,
        sql: context.sql!,
        draftRevision: context.draftRevision,
        contextSha256: context.contextSha256,
      },
      sqlAuth
    );
    expect(result).toMatchObject({
      status: 'valid',
      semanticDocument: document,
      inputAdditions: [],
    });

    const edited = await proposeSql(h, `${sql} WHERE c.country IS NOT NULL`);
    expect(edited.semanticPlan.sha256).not.toBe(document.semanticPlan.sha256);
    expect(edited.sidecar.fields.map(({ fieldId }) => fieldId)).toEqual(
      expect.arrayContaining(document.sidecar.fields.slice(-2).map(({ fieldId }) => fieldId))
    );
  });

  it('proposes repairing a missing explicit binding when the saved SQL is unchanged', async () => {
    const h = modelSqlHarness();
    const document = await proposeSql(h, 'SELECT country FROM client');
    const transform = h.draft.nodes.find((node) => node.id === sqlTarget.transformNodeId)!;
    retainModel(transform, document);
    h.draft.edges.find((edge) => edge.sourceId === 'source-client')!.metadata = {
      inputBindings: { version: 'v1', fields: [] },
    };

    const { sql, draftRevision, contextSha256 } = await h.query.execute(sqlTarget, sqlAuth);
    expect(
      await new CompileCanvasModelSqlQuery(h.query).execute(
        { ...sqlTarget, sql: sql!, draftRevision, contextSha256 },
        sqlAuth
      )
    ).toMatchObject({
      status: 'valid',
      inputAdditions: [{ nodeId: 'source-client', columnId: 'country' }],
    });
  });

  it('validates an edited output that keeps a saved opaque physical field', async () => {
    const h = modelSqlHarness();
    const candidate = await proposeSql(h, 'SELECT client_id, country FROM client');
    const semanticDocument = withOpaqueCountry(candidate);
    const transform = h.draft.nodes.find((node) => node.id === sqlTarget.transformNodeId)!;
    retainModel(transform, semanticDocument);
    const query = new CompileCanvasModelSqlQuery(h.query);
    const source = h.draft.nodes.find((node) => node.id === 'source-client')!;
    source.metadata = {
      ...source.metadata,
      columns: [
        { name: 'client_id', type: 'text', nullable: true },
        { name: 'country', type: 'unknown', nullable: true },
      ],
    };
    const context = await h.query.execute(sqlTarget, sqlAuth);
    if (context.sql == null) throw new Error(JSON.stringify(context.diagnostics));
    const input = {
      ...sqlTarget,
      draftRevision: context.draftRevision,
      contextSha256: context.contextSha256,
      sql: context.sql,
    };
    const edited = { ...input, sql: 'SELECT client.country AS market FROM client' };
    const compiled = await query.execute(edited, sqlAuth);
    expect(compiled).toMatchObject({
      status: 'valid',
      columns: [{ name: 'market', dataType: 'unbound' }],
      semanticDocument: {
        sidecar: { relations: expect.arrayContaining([semanticDocument.sidecar.relations[0]]) },
      },
    });
    for (const clause of ['WHERE country IS NOT NULL', 'ORDER BY market', 'ORDER BY 1']) {
      const sql = edited.sql + ' ' + clause;
      expect(await query.execute({ ...edited, sql }, sqlAuth)).toMatchObject({
        status: 'invalid',
        diagnostics: [expect.objectContaining({ code: 'unknown_type' })],
      });
    }
  });

  it.each([
    ['integer', false, 'integer', 'i32'],
    ['int4', true, 'integer', 'i32'],
    ['date', false, 'date', 'date'],
    ['numeric(10,2)', false, 'numeric(10,2)', 'decimal'],
  ] as const)(
    'compiles inspector SQL with a retained %s field',
    async (type, nullable, dataType, kind) => {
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
        dataType,
        nullable,
      });
      expect(context.sql).toEqual(expect.any(String));
      const proposed = await proposeSql(h, context.sql!);
      const analysis = deriveSubstraitSchemas({
        plan: decodeDvtSubstraitPlanV1(proposed),
        sidecar: proposed.sidecar,
      });
      const retainedRead = legacy.sidecar.relations.find((relation) => relation.sourceRef != null)!;
      const typed = analysis.schemas.get(retainedRead.relationId)?.[1]?.type;
      expect(typed?.kind.case).toBe(kind);
      expect(JSON.stringify(h.record.draftPayload)).toBe(snapshot);
    }
  );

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
