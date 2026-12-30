/** Own the searchable, localized text of a project catalogue row. */
import type { CanvasExplorerItem } from './canvasExplorerItems';

import type { CanvasResourceLabels } from '../canvasResourceKind';

export function canvasExplorerSearchText(
  item: CanvasExplorerItem,
  labels: CanvasResourceLabels
): string {
  return [
    item.label,
    item.description,
    item.searchText,
    ...(item.details ?? []).map((detail) => detail.value),
    item.resourceKind && labels[item.resourceKind],
  ]
    .filter(Boolean)
    .join(' ')
    .toLocaleLowerCase();
}

export function normalizeCanvasExplorerQuery(query: string): string {
  return query.trim().toLocaleLowerCase();
}
