/** Bind a standalone analysis read to one saved project, file and execution target. */
import { z } from 'zod';

import { isSha256HexString, SHA256_HEX_STRING_MESSAGE } from '../../utils/contractPrimitives.js';
import { WorkspaceRelativeProjectRootSchema } from '../planner/CanvasAuthoringAuthorityBinding.v1.js';

const digest = z.string().refine(isSha256HexString, SHA256_HEX_STRING_MESSAGE);
const literal = z.string().trim().min(1).max(512);
const dependencies = z.array(literal).refine((ids) => new Set(ids).size === ids.length);
const selection = {
  uniqueId: literal.regex(/^analysis\.[^.\s]+\.\S+$/u),
  originalFilePath: WorkspaceRelativeProjectRootSchema.refine(
    (path) => path.endsWith('.sql') && !path.includes('\0')
  ),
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
    compiledSql: z
      .string()
      .max(1024 * 1024)
      .refine((sql) => sql.trim().length > 0),
  })
  .strict();

export type DbtAnalysisFile = z.infer<typeof DbtAnalysisFileSchema>;
export type DbtCompileAnalysisRequest = z.infer<typeof DbtCompileAnalysisRequestSchema>;
export type CompiledDbtAnalysis = z.infer<typeof CompiledDbtAnalysisSchema>;
