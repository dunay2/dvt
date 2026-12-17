/**
 * Owned concern: Manual identity with a non-null business key scoped to one workspace.
 * @baseline ADR-0041: Validate workspace entity identity at the contract boundary.
 * @decision Record explicit business keys separately from the source bindings that supply them.
 * @version 1.0.0
 */
import { z } from 'zod';

const label = z
  .string()
  .trim()
  .min(1)
  .max(200)
  .refine((value) => !value.includes('\0'));
const column = z
  .string()
  .min(1)
  .max(256)
  .refine((value) => !value.includes('\0'));
const attribute = z.strictObject({ id: z.uuid(), name: label, column: column.optional() });
const sourceBinding = z.strictObject({
  sourceId: z.string().min(1).max(512),
  fingerprint: z.string().regex(/^[0-9a-f]{64}$/),
});

function unique(values: string[]): boolean {
  return new Set(values).size === values.length;
}

export const EntityDefinitionSchema = z
  .strictObject({
    id: z.uuid(),
    name: label,
    description: z
      .string()
      .trim()
      .max(2000)
      .refine((value) => !value.includes('\0')),
    grain: label,
    attributes: z.array(attribute).min(1).max(512),
    key: z.array(z.uuid()).min(1).max(512),
    source: sourceBinding.optional(),
  })
  .refine(({ attributes, key }) => {
    const ids = attributes.map((item) => item.id);
    return unique(ids) && unique(key) && key.every((id) => ids.includes(id));
  }, 'The key must reference distinct attributes')
  .refine(
    ({ attributes }) => unique(attributes.map((item) => item.name.toLowerCase())),
    'Attribute names must be distinct'
  )
  .refine(({ attributes, source }) => {
    const columns = attributes.flatMap((item) => (item.column === undefined ? [] : [item.column]));
    if (!source) return columns.length === 0;
    return columns.length === attributes.length && unique(columns);
  }, 'A source needs one distinct column per attribute');

export const AcceptEntityIdentitySchema = z.strictObject({
  intentId: z.uuid(),
  expectedRevision: z.int().min(0).max(2147483646),
  definition: EntityDefinitionSchema,
});

export const EntityRevisionSchema = z.strictObject({
  definition: EntityDefinitionSchema,
  revision: z.int().positive(),
  owner: z.string().min(1),
  author: z.string().min(1),
  updatedAt: z.iso.datetime(),
});

export const EntitySourceSchema = sourceBinding.extend({
  name: z.string().min(1),
  columns: z.array(column).min(1).max(512),
});

export const EntityModelSchema = z.strictObject({
  canWrite: z.boolean(),
  entities: z.array(EntityRevisionSchema),
  sources: z.array(EntitySourceSchema),
});

export type EntityDefinition = z.infer<typeof EntityDefinitionSchema>;
export type AcceptEntityIdentity = z.infer<typeof AcceptEntityIdentitySchema>;
export type EntityRevision = z.infer<typeof EntityRevisionSchema>;
export type EntitySource = z.infer<typeof EntitySourceSchema>;
export type EntityModel = z.infer<typeof EntityModelSchema>;
