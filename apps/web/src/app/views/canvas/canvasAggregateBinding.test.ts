import { describe, expect, it } from 'vitest';
import { projectSubstraitToPostgresSql } from '@dvt/postgres-projection';
import { deriveSubstraitSchemas } from '@dvt/substrait-analysis';
import { applySelectedRelationAggregate } from './canvasSelectedRelationAggregate';
import {
  groupedSales,
  selectedAggregate,
  reopen,
  groupingEdit,
} from './canvasAggregateBinding.test-support';

describe('editing a two-key PostgreSQL aggregate', () => {
  it('changes the second key and retains the cast, measure, identities and consumers through reopen', async () => {
    const { session, document, relationId, request, id } = await groupingEdit();
    const before = await session.query(relationId);
    const edited = await applySelectedRelationAggregate(session, {
      ...request,
      additionalGroupFieldIds: [id('zona')],
    });
    const reopened = reopen(edited);
    const after = deriveSubstraitSchemas(reopened).index.relations.get(relationId)!;
    expect(after.fields.map((f) => f.fieldId)).toEqual(before.bindings.map((f) => f.fieldId));
    expect(after.fields.map((f) => f.sourceFieldId)).toEqual([id('linea'), id('zona'), undefined]);
    const original =
      deriveSubstraitSchemas(document).index.relations.get(relationId)!.relation.relType;
    const aggregate = after.relation.relType;
    if (original.case !== 'aggregate' || aggregate.case !== 'aggregate')
      throw new Error('Expected aggregate');
    expect(aggregate.value.measures).toEqual(original.value.measures);
    expect(aggregate.value.groupings).toEqual(original.value.groupings);
    const projection = await projectSubstraitToPostgresSql(reopened);
    expect(projection.sql).toContain('numeric(19, 0)');
    expect(projection.projection.outputs.at(-1)).toMatchObject({ name: 'importe', nullable: true });
    session.dispose();
  });
  it.each([[], ['linea'], ['missing'], ['familia', 'zona']].map((keys) => ({ keys })))(
    'rejects an invalid key vector without publishing %#',
    async ({ keys }) => {
      const { session, request, id } = await groupingEdit();
      const next = {
        ...request,
        additionalGroupFieldIds: keys.map((name) => (name === 'missing' ? name : id(name))),
      };
      await expect(applySelectedRelationAggregate(session, next)).rejects.toThrow();
      expect(session.revision).toBe(request.expectedRevision);
      session.dispose();
    }
  );
  it('allows the decimal result as an operand of the next SUM', async () => {
    const { session } = selectedAggregate(groupedSales());
    const input = await session.query(session.rootId);
    const fields = input.bindings;
    const draft = await applySelectedRelationAggregate(session, {
      relationId: session.rootId,
      intent: 'insert',
      expectedRevision: session.revision,
      fieldId: fields[1]!.fieldId,
      aggregateFunction: 'sum',
      measureFieldId: fields[2]!.fieldId,
      alias: 'total_cent',
    });
    const result = await projectSubstraitToPostgresSql(reopen(draft));
    expect(result.sql.match(/sum\(/gi)).toHaveLength(2);
    expect(result.sql.match(/numeric\(19, 0\)/gi)).toHaveLength(1);
    expect((await session.query(session.rootId)).fields[1]!.type.kind.value).toMatchObject({
      precision: 38,
      scale: 0,
    });
    session.dispose();
  });
});
