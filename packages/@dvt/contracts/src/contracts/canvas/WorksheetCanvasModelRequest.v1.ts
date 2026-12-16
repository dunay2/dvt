/**
 * Owned concern: Worksheet input shared by the read-only proposal and the guarded graph confirmation.
 * @baseline ADR-0041: Keep worksheet proposals and confirmation on the same boundary contract.
 * @decision Bind each logical input to the observed revision and alias before conversion.
 * @version 1.0.0
 */
import { z } from 'zod';

import { CanvasHumanNameV1Schema } from '../planner/CanvasAuthoringFieldPolicy.v1.js';
import { WorkspaceDbtModelReferenceSchema } from '../planner/WorkspaceDbtModelReference.v1.js';
import { ConnectionRefSchema } from '../source-import/ConnectedSourceRef.v1.js';

import {
  ModelSqlBufferSchema,
  ModelSqlDigestSchema,
  ModelSqlIdentitySchema,
} from './ModelSqlContext.v1.js';

const NativeModelObservationSchema = z
  .object({
    kind: z.literal('native-model'),
    canvasId: ModelSqlIdentitySchema,
    nodeId: ModelSqlIdentitySchema,
    semanticPlanSha256: ModelSqlDigestSchema,
    alias: ModelSqlIdentitySchema,
  })
  .strict();

const FileModelObservationSchema = z
  .object({
    kind: z.literal('dbt-model'),
    reference: WorkspaceDbtModelReferenceSchema,
    projectRevisionSha256: ModelSqlDigestSchema,
    analysisSha256: ModelSqlDigestSchema,
    alias: ModelSqlIdentitySchema,
    binding: z.object({ kind: z.literal('compiled'), sqlSha256: ModelSqlDigestSchema }).strict(),
  })
  .strict();

export const WorksheetCanvasModelObservationSchema = z.discriminatedUnion('kind', [
  NativeModelObservationSchema,
  FileModelObservationSchema,
]);

export const WorksheetCanvasModelRequestSchema = z
  .object({
    schemaVersion: z.literal('worksheet-canvas-model-request.v1'),
    canvasId: ModelSqlIdentitySchema,
    expectedRevision: ModelSqlIdentitySchema,
    modelId: ModelSqlIdentitySchema,
    name: CanvasHumanNameV1Schema,
    connectionRef: ConnectionRefSchema,
    sql: ModelSqlBufferSchema,
    models: z.array(WorksheetCanvasModelObservationSchema).max(64),
    verifyContextSha256: ModelSqlDigestSchema.optional(),
  })
  .strict()
  .refine(
    (request) => new Set(request.models.map((model) => model.alias)).size === request.models.length,
    'Model aliases must be unambiguous.'
  );

export type WorksheetCanvasModelObservation = z.infer<typeof WorksheetCanvasModelObservationSchema>;
export type WorksheetCanvasModelRequest = z.infer<typeof WorksheetCanvasModelRequestSchema>;
