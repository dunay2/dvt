import { describe, expect, it } from 'vitest';

import { context, fixture, node, reference } from './dbtModelProducer.fixtures.js';

const client = reference.fields[0];
const amount = { fieldId: 'assigned-amount', name: 'amount', dataType: 'numeric', nullable: true };
const currency = {
  fieldId: 'assigned-currency',
  name: 'currency',
  dataType: 'text',
  nullable: true,
};
const publication = { ...reference, fields: [client, amount] };
const instance = { ...node, metadata: { dbtModelReference: publication } };
const sql = 'SELECT amount, client_id FROM raw.orders';

describe('ordered dbt field declarations', () => {
  it.each([
    { change: 'reordered', fields: [amount, client] },
    { change: 'extended', fields: [client, amount, currency] },
  ])('rejects a $change declaration before describing SQL', async ({ fields }) => {
    const f = fixture(sql, { ...reference, fields });
    await expect(f.resolver.resolve([instance], context)).rejects.toThrow(
      'referenced model fields'
    );
    expect(f.describeOutput).not.toHaveBeenCalled();
  });

  it('binds reordered physical columns by name and retains logical order and assigned IDs', async () => {
    const f = fixture(sql, publication);
    f.describeOutput.mockResolvedValue(
      new Map([
        ['amount', 'numeric(12,2)'],
        ['client_id', 'text'],
      ])
    );
    const producers = await f.resolver.resolve([instance], context);
    const producer = producers.get(instance.id)!;
    expect(producer.observedOutput?.fields).toEqual([
      { name: 'client_id', postgresType: 'text' },
      { name: 'amount', postgresType: 'numeric(12,2)' },
    ]);
    expect(producer.document.sidecar.fields.map((field) => field.fieldId)).toEqual([
      client.fieldId,
      amount.fieldId,
    ]);
    expect(producer.projection.projection.resultRelationId).toBe(reference.relationId);
  });
});
