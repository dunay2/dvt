/** Model output actions and column provenance in the semantic inspector. */
const en = {
  hide: 'Hide sample',
  lineage: 'Lineage',
  choose: 'Select an output column',
  unresolved: 'Some inputs could not be identified in this model.',
  independent: 'The analysis found no input column for this value.',
  follow: 'Inspect input',
};
const es: typeof en = {
  hide: 'Ocultar muestra',
  lineage: 'Linaje',
  choose: 'Elige una columna de salida',
  unresolved: 'No se han podido identificar todas las entradas en este modelo.',
  independent: 'El análisis no identifica columnas de entrada para este valor.',
  follow: 'Inspeccionar entrada',
};
export function resolveModelOutputCopy(language: string) {
  return language === 'es' ? es : en;
}
