import type { WorkspaceGraphAuthoringNode } from '@dvt/contracts';
import { describe, expect, it } from 'vitest';

import { producerModelSqlPublication } from '../../../src/application/services/canvasModelSqlPublications.js';

import { context, fixture, node, reference } from './dbtModelProducer.fixtures.js';

function pedidos(
  declaration = 'numeric'
): ReturnType<typeof fixture> & { instance: WorkspaceGraphAuthoringNode } {
  const model = {
    ...reference,
    uniqueId: 'model.demo.pedidos',
    fields: [{ fieldId: 'assigned-amount', name: 'amount', dataType: declaration, nullable: true }],
  };
  const instance = { ...node, name: 'pedidos', metadata: { dbtModelReference: model } };
  const f = fixture('SELECT amount FROM raw.orders WHERE amount IS NOT NULL', model);
  return { ...f, instance };
}

describe('published dbt numeric fields', () => {
  it('resolves both placements against one verified descriptor and publishes the assigned field identity', async () => {
    const f = pedidos();
    f.describeOutput.mockResolvedValue(new Map([['amount', 'numeric(12,2)']]));
    const producers = await f.resolver.resolve(
      [f.instance, { ...f.instance, id: 'second' }],
      context
    );
    expect(f.describeOutput).toHaveBeenCalledExactlyOnceWith(
      { database: 'demo', credentialRef: 'env:WAREHOUSE' },
      expect.stringMatching(/WHERE\s+amount IS NOT NULL/i)
    );
    for (const producer of producers.values()) {
      const publication = producerModelSqlPublication(
        f.instance,
        producer.document,
        producer.connection
      );
      expect(publication.columns).toEqual([
        { id: 'assigned-amount', name: 'amount', dataType: 'numeric(12,2)', nullable: true },
      ]);
      expect(publication.input.columns[0]?.type.kind.value).toMatchObject({
        precision: 12,
        scale: 2,
      });
    }
  });

  it.each([
    ['integer', new Map([['amount', 'text']])],
    ['integer', new Map()],
    ['date', new Map([['duplicated_name_was_excluded', 'date']])],
    ['numeric', new Map()],
    ['numeric(12,2)', new Map([['amount', 'numeric(8,4)']])],
    ['numeric', new Map([['another_column', 'numeric(12,2)']])],
  ] as const)(
    'leaves unavailable or contradictory evidence unbound for %s',
    async (declaration, output) => {
      const f = pedidos(declaration);
      f.describeOutput.mockResolvedValue(output);
      const producer = (await f.resolver.resolve([f.instance], context)).get(f.instance.id)!;
      expect(
        producerModelSqlPublication(f.instance, producer.document, producer.connection).columns[0]
      ).toMatchObject({ id: 'assigned-amount', dataType: null, nullable: null });
    }
  );

  it.each([
    ['DATE', 'date', 'date', {}],
    ['int4', 'integer', 'i32', {}],
    ['smallint', 'smallint', 'i16', {}],
    ['character(2)', 'character(2)', 'fixedChar', { length: 2 }],
    ['varchar', 'character varying(80)', 'varchar', { length: 80 }],
    ['timestamptz', 'timestamp(2) with time zone', 'precisionTimestampTz', { precision: 2 }],
    ['numeric(10,2)', 'numeric(10,2)', 'decimal', { precision: 10, scale: 2 }],
  ] as const)('materializes the published %s type', async (declared, actual, kind, attributes) => {
    const f = pedidos(declared);
    f.describeOutput.mockResolvedValue(new Map([['amount', actual]]));
    const producer = (await f.resolver.resolve([f.instance], context)).get(f.instance.id)!;
    const published = producerModelSqlPublication(
      f.instance,
      producer.document,
      producer.connection
    );
    expect(published.input.columns[0]?.type.kind).toMatchObject({ case: kind, value: attributes });
  });

  it('uses the primitive file declaration when no warehouse target was verified', async () => {
    const f = pedidos('integer');
    f.projectValidatedAnalysis.mockResolvedValue(f.projection);
    const producer = (await f.resolver.resolve([f.instance], context)).get(f.instance.id)!;
    const published = producerModelSqlPublication(
      f.instance,
      producer.document,
      producer.connection
    );
    expect(published.input.columns[0]?.type.kind.case).toBe('i32');
    expect(f.describeOutput).not.toHaveBeenCalled();
  });

  it('rejects file access before asking for PostgreSQL metadata', async () => {
    const f = pedidos();
    f.authorize.mockResolvedValue({ ok: false });
    await expect(f.resolver.resolve([f.instance], context)).rejects.toThrow();
    expect(f.describeOutput).not.toHaveBeenCalled();
  });
});
