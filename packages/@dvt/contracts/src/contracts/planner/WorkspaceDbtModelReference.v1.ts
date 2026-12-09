/**
 * File authority and assigned publication identities; never executable SQL or credentials.
 * @baseline ADR-0060: Model references retain project-file authoring authority.
 * @baseline ADR-0064: Native references preserve assigned relation and field identities.
 * @decision Refer to the selected model and scoped connection without copying executable SQL.
 * @consequence Placed instances retain their producer and output identities.
 * @version 1.0.0
 */
import { z } from 'zod';

import { ModelSqlDigestSchema } from '../canvas/ModelSqlContext.v1.js';
import { CompileGraphDbtModelsRequestSchema } from '../dbt-project/GraphDbtModelCompilation.v1.js';
import { ConnectionRefSchema } from '../source-import/ConnectedSourceRef.v1.js';

const Identity = z
  .string()
  .min(1)
  .refine((value) => value === value.trim());

export const WorkspaceDbtModelOutputObservationSchema = z
  .object({
    projectRevisionSha256: ModelSqlDigestSchema,
    analysisSha256: ModelSqlDigestSchema,
    fields: z
      .array(z.object({ name: Identity, postgresType: Identity.nullable() }).strict())
      .min(1),
  })
  .strict();

export type WorkspaceDbtModelOutputObservation = z.infer<
  typeof WorkspaceDbtModelOutputObservationSchema
>;

type FieldDeclaration = Readonly<{ name: string; dataType?: string | null | undefined }>;

/** Match the public file declaration independently of IDs assigned to placed instances. */
export function hasSameDbtModelFieldDeclarations(
  expected: readonly FieldDeclaration[],
  actual: readonly FieldDeclaration[]
): boolean {
  if (actual.length !== expected.length) return false;
  return expected.every(({ name, dataType }, ordinal) => {
    const field = actual[ordinal]!;
    return field.name === name && field.dataType === dataType;
  });
}

export function hasSameDbtModelOutput(
  expected: WorkspaceDbtModelOutputObservation,
  actual: WorkspaceDbtModelOutputObservation | undefined
): boolean {
  if (actual?.projectRevisionSha256 !== expected.projectRevisionSha256) return false;
  return hasSameDbtModelOutputFields(expected, actual);
}

export function hasSameDbtModelOutputFields(
  expected: WorkspaceDbtModelOutputObservation,
  actual: WorkspaceDbtModelOutputObservation
): boolean {
  if (actual.fields.length !== expected.fields.length) return false;
  return expected.fields.every(({ name, postgresType }, ordinal) => {
    const observed = actual.fields[ordinal]!;
    return observed.name === name && observed.postgresType === postgresType;
  });
}

export const WorkspaceDbtModelReferenceSchema = z
  .object({
    schemaVersion: z.literal('workspace-dbt-model-reference.v1'),
    canvasId: Identity,
    uniqueId: CompileGraphDbtModelsRequestSchema.shape.selectors.element.refine(
      (value) => value.startsWith('model.') && value.split('.').length >= 3
    ),
    relationId: Identity,
    connectionRef: ConnectionRefSchema,
    observedOutput: WorkspaceDbtModelOutputObservationSchema.optional(),
    fields: z
      .array(
        z
          .object({
            fieldId: Identity,
            name: Identity,
            dataType: Identity,
            nullable: z.literal(true),
          })
          .strict()
      )
      .min(1),
  })
  .strict()
  .superRefine((reference, context) => {
    for (const key of ['fieldId', 'name'] as const) {
      if (new Set(reference.fields.map((field) => field[key])).size !== reference.fields.length)
        context.addIssue({
          code: 'custom',
          path: ['fields'],
          message: `Duplicate model output ${key}.`,
        });
    }
    const observed = reference.observedOutput?.fields;
    if (
      observed &&
      (observed.length !== reference.fields.length ||
        observed.some((field, ordinal) => field.name !== reference.fields[ordinal]?.name))
    )
      context.addIssue({
        code: 'custom',
        path: ['observedOutput', 'fields'],
        message: 'A Model output observation must preserve the declared field order and names.',
      });
  });

export type WorkspaceDbtModelReference = z.infer<typeof WorkspaceDbtModelReferenceSchema>;

export function readWorkspaceDbtModelReference(
  node: Readonly<{ metadata?: unknown }>
): WorkspaceDbtModelReference | undefined {
  const { metadata } = node;
  if (typeof metadata !== 'object' || metadata === null) return undefined;
  const value: unknown = Reflect.get(metadata, 'dbtModelReference');
  return value === undefined ? undefined : WorkspaceDbtModelReferenceSchema.parse(value);
}
