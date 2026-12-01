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
    f.describeOutput.mockResolvedValue(new Map([['amount', { precision: 12, scale: 2 }]]));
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
        { id: 'assigned-amount', name: 'amount', dataType: 'decimal', nullable: true },
      ]);
      expect(publication.input.columns[0]?.type.kind.value).toMatchObject({
        precision: 12,
        scale: 2,
      });
    }
  });

  it.each([
    ['numeric', new Map()],
    ['numeric(12,2)', new Map([['amount', { precision: 8, scale: 4 }]])],
    ['numeric', new Map([['another_column', { precision: 12, scale: 2 }]])],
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

  it('rejects file access before asking for PostgreSQL metadata', async () => {
    const f = pedidos();
    f.authorize.mockResolvedValue({ ok: false });
    await expect(f.resolver.resolve([f.instance], context)).rejects.toThrow();
    expect(f.describeOutput).not.toHaveBeenCalled();
  });
});
