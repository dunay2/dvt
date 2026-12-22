/** Owned concern: localized copy for the operator form component. */
export const operatorFormCopy = {
  en: {
    windowFunction: 'Window function',
    measure: 'Aggregate function',
    measureField: 'Measure field',
    chooseMeasure: 'Choose a numeric field',
    sumUnavailable: 'SUM requires an admitted numeric field. None is available.',
    sumExcluded: 'SUM excludes fields without an admitted numeric type',
    field: 'Field',
    textField: 'Field',
    priority: 'Keys in priority order',
    direction: 'Direction and nulls',
    removeKey: 'Remove key',
    addKey: 'Add key',
    unlimited: 'Unlimited',
    fetchOrderHint: 'To select a predictable subset, sort the input with keys that break ties.',
    comparison: 'Comparison',
    invalidFilter:
      'Check the value against the selected field type. For decimal values use a dot and keep the field precision and scale.',
    value: 'Value',
    result: 'Result name',
    invalid:
      'Check fields and values. Duplicate keys, negatives, fractions, and i64 overflow are not admitted.',
    remove: 'Remove operation',
    cancel: 'Cancel',
    done: 'Done',
    description: 'On the current model output. Changes remain in the draft.',
  },
  es: {
    windowFunction: 'Función de ventana',
    measure: 'Función de agregado',
    measureField: 'Campo de la medida',
    chooseMeasure: 'Elige un campo numérico',
    sumUnavailable: 'SUM requiere un campo numérico compatible. No hay ninguno disponible.',
    sumExcluded: 'SUM omite los campos sin un tipo numérico compatible',
    field: 'Campo',
    textField: 'Campo',
    priority: 'Claves en orden de prioridad',
    direction: 'Dirección y nulos',
    removeKey: 'Quitar clave',
    addKey: 'Añadir clave',
    unlimited: 'Sin límite',
    fetchOrderHint:
      'Para elegir un subconjunto predecible, ordena la entrada con claves que deshagan los empates.',
    comparison: 'Comparación',
    invalidFilter:
      'Comprueba el tipo del campo. Si usas un decimal, escribe un punto y respeta su precisión y escala.',
    value: 'Valor',
    result: 'Nombre del resultado',
    invalid:
      'Revisa los campos y valores. No se admiten claves repetidas, negativos, fracciones ni overflow i64.',
    remove: 'Retirar operación',
    cancel: 'Cancelar',
    done: 'Aceptar',
    description: 'Sobre la salida actual del modelo. Los cambios permanecen en el borrador.',
  },
};

export type OperatorFormCopy = typeof operatorFormCopy.en;
