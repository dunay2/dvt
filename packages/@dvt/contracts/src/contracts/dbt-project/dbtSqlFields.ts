/**
 * Shared file identity and response bounds for native dbt SQL inspection.
 * @baseline ADR-0060: Native dbt files own model definitions.
 * @decision Share file identity, dependency and SQL bounds between compilation and preview.
 * @version 1.0.0
 */
import { z } from 'zod';

import { isSha256HexString, SHA256_HEX_STRING_MESSAGE } from '../../utils/contractPrimitives.js';
import { WorkspaceRelativeProjectRootSchema } from '../planner/CanvasAuthoringAuthorityBinding.v1.js';

export const digest = z.string().refine(isSha256HexString, SHA256_HEX_STRING_MESSAGE);
export const literal = z.string().trim().min(1).max(512);
export const dependencies = z.array(literal).refine((ids) => new Set(ids).size === ids.length);
export const sqlPath = WorkspaceRelativeProjectRootSchema.refine(
  (path) => path.endsWith('.sql') && !path.includes('\0')
);
export const compiledSql = z
  .string()
  .max(1024 * 1024)
  .refine((sql) => sql.trim().length > 0);
