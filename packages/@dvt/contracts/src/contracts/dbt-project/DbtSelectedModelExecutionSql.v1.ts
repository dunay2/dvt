/**
 * Read-only file Model SQL and its assigned publication signature.
 * @baseline ADR-0060: Native dbt project files remain the Model authoring authority.
 * @decision Publish selected-model SQL with exact project, analysis and SQL digests.
 * @consequence Reading executable SQL does not persist or replace a Model definition.
 * @version 1.0.0
 */
import { z } from 'zod';

import { ModelSqlDigestSchema, MODEL_SQL_MAX_LENGTH } from '../canvas/ModelSqlContext.v1.js';
import {
  TRANSFORM_DATA_SAMPLE_MAX_COLUMNS,
  TRANSFORM_DATA_SAMPLE_MAX_LIMIT,
  TransformDataSampleRowSchema,
} from '../canvas/TransformDataSample.v1.js';
import { LiveDataPreviewProvenanceSchema } from '../data-access/DataAccess.v1.js';
import { WorkspaceDbtModelReferenceSchema } from '../planner/WorkspaceDbtModelReference.v1.js';
import { SourceObjectColumnSchema } from '../source-import/SourceObjectCatalog.js';

const PreviewLimit = z.number().int().positive().max(TRANSFORM_DATA_SAMPLE_MAX_LIMIT);

export const DbtSelectedModelDataSampleSchema = z
  .object({
    columns: z.array(SourceObjectColumnSchema).max(TRANSFORM_DATA_SAMPLE_MAX_COLUMNS),
    rows: z.array(TransformDataSampleRowSchema).max(TRANSFORM_DATA_SAMPLE_MAX_LIMIT),
    truncated: z.boolean(),
    limit: PreviewLimit,
    provenance: LiveDataPreviewProvenanceSchema.safeExtend({ sourceRefs: z.tuple([]) }),
    compiledAnalysisSha256: ModelSqlDigestSchema,
  })
  .strict()
  .refine((value) => value.provenance.limit === value.limit)
  .refine((value) => value.rows.length <= value.limit)
  .refine((value) => value.rows.every((row) => row.values.length === value.columns.length));

export const DbtSelectedModelExecutionSqlSelectionSchema = z
  .object({
    expectedProjectRevision: ModelSqlDigestSchema.optional(),
    previewLimit: PreviewLimit.optional(),
  })
  .strict();

export const DbtSelectedModelExecutionSqlSchema = z
  .object({
    schemaVersion: z.literal('dbt-selected-model-execution-sql.v1'),
    reference: WorkspaceDbtModelReferenceSchema,
    projectRevisionSha256: ModelSqlDigestSchema,
    analysisSha256: ModelSqlDigestSchema,
    sqlSha256: ModelSqlDigestSchema,
    sql: z.string().min(1).max(MODEL_SQL_MAX_LENGTH),
  })
  .strict()
  .superRefine((receipt, context) => {
    const observation = receipt.reference.observedOutput;
    if (
      observation != null &&
      (observation.projectRevisionSha256 !== receipt.projectRevisionSha256 ||
        observation.analysisSha256 !== receipt.analysisSha256)
    )
      context.addIssue({
        code: 'custom',
        path: ['reference', 'observedOutput'],
        message: 'Output observation must belong to the selected Model revision.',
      });
  });

export type DbtSelectedModelExecutionSqlSelection = z.infer<
  typeof DbtSelectedModelExecutionSqlSelectionSchema
>;
export type DbtSelectedModelExecutionSql = z.infer<typeof DbtSelectedModelExecutionSqlSchema>;
export type DbtSelectedModelDataSample = z.infer<typeof DbtSelectedModelDataSampleSchema>;
