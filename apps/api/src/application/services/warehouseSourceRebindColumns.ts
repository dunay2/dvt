/** Verify schema compatibility independently of draft editing and dbt persistence. */
import {
  SourceObjectColumnSchema,
  type SourceObjectColumn,
  type WorkspaceGraphAuthoringNode,
} from '@dvt/contracts';

import {
  WarehouseSourceRebindUnverifiedError,
  WarehouseSourceRebindSchemaDriftError,
} from '../ports/warehouseSourceRebind.js';

export function readPersistedColumns(
  node: WorkspaceGraphAuthoringNode
): readonly SourceObjectColumn[] {
  const parsed = SourceObjectColumnSchema.array().safeParse(node.metadata?.columns);
  if (!parsed.success) {
    throw new WarehouseSourceRebindUnverifiedError(
      'The logical Source has no complete persisted column schema for compatibility verification.'
    );
  }
  assertUniqueColumnNames(parsed.data);
  return parsed.data;
}

export function assertCompatibleColumns(
  current: readonly SourceObjectColumn[],
  target: readonly SourceObjectColumn[] | undefined
): void {
  if (target == null) {
    throw new WarehouseSourceRebindUnverifiedError(
      'The target warehouse object has no complete column schema for compatibility verification.'
    );
  }
  assertUniqueColumnNames(target);
  if (current.length !== target.length) throw new WarehouseSourceRebindSchemaDriftError();
  const targetByName = new Map(target.map((column) => [column.name, column] as const));
  for (const currentColumn of current) {
    const targetColumn = targetByName.get(currentColumn.name);
    if (!matchesColumn(currentColumn, targetColumn)) {
      throw new WarehouseSourceRebindSchemaDriftError();
    }
  }
}

function matchesColumn(
  current: SourceObjectColumn,
  target: SourceObjectColumn | undefined
): boolean {
  if (target == null) return false;
  return (
    normalizeType(current.type) === normalizeType(target.type) &&
    current.nullable === target.nullable
  );
}

function assertUniqueColumnNames(columns: readonly Readonly<{ name: string }>[]): void {
  if (new Set(columns.map((column) => column.name)).size !== columns.length) {
    throw new WarehouseSourceRebindUnverifiedError(
      'Column identity is ambiguous in Source schema evidence.'
    );
  }
}

function normalizeType(value: string): string {
  return value.trim().toLowerCase().replaceAll(/\s+/g, ' ');
}
