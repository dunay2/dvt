/** Own the searchable, localized text of a project catalogue row. */
import { titleCaseIdentifier } from '../../../plugins/graph/graphNodeTitlePresentation';
import type { CanvasExplorerItem } from './canvasExplorerItems';

import type { CanvasResourceLabels } from '../canvasResourceKind';

/** Index the display spelling as an alias, keeping the raw identifier searchable. */
export function catalogueIdentifierText(identifier: string): string {
  return normalizeCatalogueQuery(identifier + ' ' + titleCaseIdentifier(identifier));
}

export function normalizeCatalogueQuery(query: string): string {
  return normalizeCanvasExplorerQuery(query).replace(/\s+/gu, ' ');
}

export function canvasExplorerSearchText(
  item: CanvasExplorerItem,
  labels: CanvasResourceLabels
): string {
  return [
    catalogueIdentifierText(item.label),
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
