/** Shared structural/type admission rules for canonical field projections. */
import {
  resolvePostgresFieldType,
  inspectPostgresFieldType,
  normalizeProjectionDataType,
} from '@dvt/postgres-projection';
import type { Type } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
export {
  readHasOnlyProjectionSemantics,
  projectHasOnlyFieldSelection,
  sortedRelationFields,
} from '@dvt/postgres-projection';

export function createProjectionType(dataType: string): Type {
  return resolvePostgresFieldType(dataType, true);
}

export { inspectPostgresFieldType as inspectProjectionDataType };

export function canonicalizeDvtSubstraitProjectionDataType(dataType: unknown): string {
  return (
    inspectPostgresFieldType(createProjectionType(normalizeProjectionDataType(dataType))) ??
    'unknown'
  );
}
