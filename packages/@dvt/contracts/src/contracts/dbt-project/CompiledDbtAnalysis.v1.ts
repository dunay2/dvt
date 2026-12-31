/**
 * Bind a standalone analysis read to one saved project, file and execution target.
 * @baseline ADR-0060: Native dbt files own model definitions.
 * @decision Bind compiled analysis to the selected project, file and execution target.
 * @version 1.0.0
 */
import { z } from 'zod';

import { WorkspaceRelativeProjectRootSchema } from '../planner/CanvasAuthoringAuthorityBinding.v1.js';

import { compiledSql, dependencies, digest, literal, sqlPath } from './dbtSqlFields.js';
const selection = {
  uniqueId: literal.regex(/^analysis\.[^.\s]+\.\S+$/u),
  originalFilePath: sqlPath,
};

export const DbtAnalysisFileSchema = z
  .object({
    ...selection,
    name: literal,
    dependencyUniqueIds: dependencies,
  })
  .strict();

export const DbtAnalysisCatalogSchema = z
  .array(DbtAnalysisFileSchema)
  .refine((files) => new Set(files.map((file) => file.uniqueId)).size === files.length)
  .refine((files) => new Set(files.map((file) => file.originalFilePath)).size === files.length);

export const DbtCompileAnalysisRequestSchema = z
  .object({
    schemaVersion: z.literal('dbt-compile-analysis-request.v1'),
    ...selection,
    canvasId: literal,
    projectRoot: WorkspaceRelativeProjectRootSchema,
    contentSetSha256: digest,
    analysisSha256: digest,
    fileSha256: digest,
    targetName: literal,
    connectionId: literal,
  })
  .strict();

export const CompiledDbtAnalysisSchema = z
  .object({
    schemaVersion: z.literal('dbt-compiled-analysis.v1'),
    request: DbtCompileAnalysisRequestSchema,
    dependencyUniqueIds: dependencies,
    compiledSql,
  })
  .strict();

export type DbtAnalysisFile = z.infer<typeof DbtAnalysisFileSchema>;
export type DbtCompileAnalysisRequest = z.infer<typeof DbtCompileAnalysisRequestSchema>;
export type CompiledDbtAnalysis = z.infer<typeof CompiledDbtAnalysisSchema>;
