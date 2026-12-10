/** Owned concern: localized operation discovery, not SQL or admission rules. */
const en = {
  add: 'Add operation',
  search: 'Search operations…',
  empty: 'No matching operations.',
  combine: 'Joins and sets',
  transform: 'Transform',
  order: 'Order and limit',
};
export type CanvasOperationMenuCopy = typeof en;

const es: CanvasOperationMenuCopy = {
  add: 'Añadir operación',
  search: 'Buscar operaciones…',
  empty: 'No hay operaciones que coincidan.',
  combine: 'Combinaciones y conjuntos',
  transform: 'Transformar',
  order: 'Ordenar y limitar',
};
export function resolveCanvasOperationMenuCopy(language: string): CanvasOperationMenuCopy {
  return language === 'es' ? es : en;
}
