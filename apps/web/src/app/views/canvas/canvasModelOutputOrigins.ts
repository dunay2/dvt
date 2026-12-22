/** Map canonical value dependencies to the visible Read occurrences of one model. */
import type { CanvasRelationalTreeNode } from './canvasRelationalTreeProjection';
import { flattenCanvasRelationalTree } from './canvasRelationalTreeWorkbenchModel';

type Origin = Readonly<{
  relationId: string;
  ordinal: number;
  source: string;
  alias: string | null;
  column: string;
}>;

function inputTitle(node: CanvasRelationalTreeNode) {
  const { physicalSource, displayName } = node;
  const source = physicalSource?.qualifiedName ?? displayName;
  const alias = displayName === physicalSource?.name || displayName === source ? null : displayName;
  return { source, alias };
}

function occurrenceFields(node: CanvasRelationalTreeNode, index: number) {
  const { relationId } = node;
  if (node.operator !== 'read') return [];
  if (node.rowUnavailable || relationId == null) return [];
  const { source, alias } = inputTitle(node);
  if (!source) return [];
  return node.output.fields.flatMap((field) => {
    if (!field.displayName) return [];
    const origin: Origin = {
      relationId,
      ordinal: index + 1,
      source,
      alias,
      column: field.displayName,
    };
    return [{ id: field.fieldId, origin }];
  });
}

export function modelOutputOrigins(root: CanvasRelationalTreeNode, fieldIds: readonly string[]) {
  const producers = new Map<string, Origin | null>();
  for (const { id, origin } of flattenCanvasRelationalTree(root).flatMap(occurrenceFields)) {
    producers.set(id, producers.has(id) ? null : origin);
  }
  const unique = new Set(fieldIds);
  const origins = [...unique].flatMap((id) => producers.get(id) ?? []);
  return { origins, unresolved: unique.size - origins.length };
}
