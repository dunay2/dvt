/**
 * Optional saved model selection and its transient result on an accepted preview.
 * @baseline ADR-0060: Native dbt files own model definitions.
 * @decision Match the saved file identity and digest before returning transient SQL on a preview.
 * @version 1.0.0
 */
import { z } from 'zod';

import { compiledSql, dependencies, digest, literal, sqlPath } from './dbtSqlFields.js';

export const DbtModelSqlSelectionSchema = z
  .object({
    uniqueId: literal.regex(/^model\.[^.\s]+\.\S+$/u),
    fileSha256: digest,
  })
  .strict();

export const DbtModelPreviewSqlSchema = DbtModelSqlSelectionSchema.extend({
  originalFilePath: sqlPath,
  dependencyUniqueIds: dependencies.refine((ids) => ids.length <= 2048),
  compiledSql,
}).strict();

export type DbtModelSqlSelection = z.infer<typeof DbtModelSqlSelectionSchema>;
export type DbtModelPreviewSql = z.infer<typeof DbtModelPreviewSqlSchema>;

/** Match the exact file identity on both sides of the preview transport. */
export function matchesDbtModelSql(
  selected: DbtModelSqlSelection,
  result: DbtModelPreviewSql | undefined
): result is DbtModelPreviewSql {
  return selected.uniqueId === result?.uniqueId && selected.fileSha256 === result.fileSha256;
}
