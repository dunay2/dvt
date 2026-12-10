/** Owned concern: localized operation discovery, not SQL or admission rules. */
import type { CanvasMenuOperation } from './canvasOperationMenuModel';

const en = {
  add: 'Add operation',
  search: 'Search operations…',
  empty: 'No matching operations.',
  combine: 'Joins and sets',
  combineInputs: 'Connect the inputs after adding the operation.',
  transform: 'Transform',
  order: 'Order and limit',
  descriptions: {
    inner_join: 'Matching pairs only',
    left_join: 'All left rows and their matches',
    right_join: 'All right rows and their matches',
    full_outer_join: 'All rows from both inputs',
    cross_join: 'Every left and right pair',
    left_semi_join: 'Left rows with a match',
    right_semi_join: 'Right rows with a match',
    left_anti_join: 'Left rows without a match',
    right_anti_join: 'Right rows without a match',
  } satisfies Partial<Record<CanvasMenuOperation, string>>,
};
export type CanvasOperationMenuCopy = typeof en;

const es: CanvasOperationMenuCopy = {
  add: 'Añadir operación',
  search: 'Buscar operaciones…',
  empty: 'No hay operaciones que coincidan.',
  combine: 'Combinaciones y conjuntos',
  combineInputs: 'Conecta las entradas después de añadir la operación.',
  transform: 'Transformar',
  order: 'Ordenar y limitar',
  descriptions: {
    inner_join: 'Solo las parejas que coinciden',
    left_join: 'Todas las filas de L y sus coincidencias',
    right_join: 'Todas las filas de R y sus coincidencias',
    full_outer_join: 'Todas las filas de ambas entradas',
    cross_join: 'Todas las parejas de L y R',
    left_semi_join: 'Filas de L con coincidencia',
    right_semi_join: 'Filas de R con coincidencia',
    left_anti_join: 'Filas de L sin coincidencia',
    right_anti_join: 'Filas de R sin coincidencia',
  },
};

export function operationDescription(
  copy: CanvasOperationMenuCopy,
  id: CanvasMenuOperation
): string | undefined {
  const descriptions: Partial<Record<CanvasMenuOperation, string>> = copy.descriptions;
  return descriptions[id];
}
export function resolveCanvasOperationMenuCopy(language: string): CanvasOperationMenuCopy {
  return language === 'es' ? es : en;
}
