/** Contract guard for opaque identities, composite keys and exact attribute bindings. */
import { describe, expect, it } from 'vitest';

import { AcceptEntityIdentitySchema } from '../src/index.js';

const key = ['440c914f-0c1c-463e-977f-fc834d160d2c', 'bd2b2208-ddc8-4af6-af24-6395b4ba3244'];
const definition = {
  id: 'ceb90a7c-5dba-490f-9f64-0889fe3bb7e3',
  name: 'Line',
  grain: 'One line per order',
  description: '',
  key,
  attributes: key.map((id, i) => ({ id, name: 'field' + i })),
};
const command = {
  intentId: '4c6805fd-dd98-4a3e-83d9-03ab7c303f14',
  expectedRevision: 0,
  definition,
};

describe('AcceptEntityIdentity', () => {
  it('round-trips an explicit composite key without granting client ownership', () => {
    expect(AcceptEntityIdentitySchema.parse(command)).toEqual(command);
    expect(AcceptEntityIdentitySchema.safeParse({ ...command, owner: 'other' }).success).toBe(
      false
    );
  });

  it('rejects missing and repeated attributes and keys outside the definition', () => {
    const duplicate = [...definition.attributes, definition.attributes[0]];
    const source = { sourceId: 'sales', fingerprint: '0'.repeat(64) };
    const repeated = definition.attributes.map((item) => ({ ...item, column: 'id' }));
    for (const patch of [
      { key: [] },
      { key: [command.intentId] },
      { key: [...key, key[0]] },
      { attributes: duplicate },
      { source },
      { source, attributes: repeated },
      { attributes: repeated },
    ]) {
      const result = AcceptEntityIdentitySchema.safeParse({
        ...command,
        definition: { ...definition, ...patch },
      });
      expect(result.success).toBe(false);
    }
  });
});
