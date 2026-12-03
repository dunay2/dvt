/** Localized labels for the shared JOIN comparison editor and inspector. */
import { useApplicationLanguageStore } from '../../../stores/applicationLanguageStore';

const en = {
  heading: 'JOIN conditions',
  empty: 'No conditions.',
  add: 'Add condition',
  edit: 'Edit condition',
  remove: 'Remove condition',
  createTitle: 'New condition',
  connector: 'Condition connector',
  dataType: 'Condition data type',
  type: 'Type',
  close: 'Close editor',
  comparison: 'Comparison',
  comparator: 'Condition comparator',
  group: 'Group with previous condition',
  groupHint: 'Group this condition with the preceding condition in parentheses.',
  save: 'Save condition',
  field: 'Field',
  value: 'Value',
  literalHint: (type: string) => `Literal of type ${type}.`,
  pairing: {
    open: 'Pair input fields',
    input: ['Left input', 'Right input'],
    search: ['Search left input fields', 'Search right input fields'],
    searchPlaceholder: 'Search fields',
    empty: 'No matching fields.',
    unknownType: 'Unknown type',
    hint: 'Drag a field to the opposite input or select one field on each side.',
    pending: 'Save or cancel the current condition before adding another pair.',
    usePair: 'Use this pair',
    convert: (side: number, type: string) => `Convert ${side === 0 ? 'L' : 'R'} to ${type}`,
    incompatible: (left: string, right: string) =>
      `${left} and ${right} require a compatible type. Choose an available conversion or prepare the input.`,
  },
  left: {
    title: 'Left operand',
    kind: 'Left operand type',
    field: 'Left operand field',
    value: 'Left operand literal value',
  },
  right: {
    title: 'Right operand',
    kind: 'Right operand type',
    field: 'Right operand field',
    value: 'Right operand literal value',
  },
};

export type JoinConditionCopy = typeof en;

const es: JoinConditionCopy = {
  heading: 'Condiciones del JOIN',
  empty: 'Sin condiciones.',
  add: 'Añadir condición',
  edit: 'Editar condición',
  remove: 'Eliminar condición',
  createTitle: 'Nueva condición',
  connector: 'Conector de la condición',
  dataType: 'Tipo de dato de la condición',
  type: 'Tipo',
  close: 'Cerrar editor',
  comparison: 'Comparación',
  comparator: 'Comparador de la condición',
  group: 'Agrupar con la condición anterior',
  groupHint: 'Crea un grupo entre paréntesis con la condición anterior.',
  save: 'Guardar condición',
  field: 'Campo',
  value: 'Valor',
  literalHint: (type) => `Literal de tipo ${type}.`,
  pairing: {
    open: 'Cremallera de condiciones',
    input: ['Entrada izquierda', 'Entrada derecha'],
    search: ['Buscar campos de la entrada izquierda', 'Buscar campos de la entrada derecha'],
    searchPlaceholder: 'Buscar campos',
    empty: 'No hay campos que coincidan.',
    unknownType: 'Tipo desconocido',
    hint: 'Arrastra un campo a la entrada opuesta o selecciona un campo de cada lado.',
    pending: 'Guarda o cancela la condición actual antes de añadir otro par.',
    usePair: 'Usar este par',
    convert: (side, type) => `Convertir ${side === 0 ? 'L' : 'R'} a ${type}`,
    incompatible: (left, right) =>
      `${left} y ${right} requieren un tipo compatible. Elige una conversión disponible o prepara la entrada.`,
  },
  left: {
    title: 'Operando izquierdo',
    kind: 'Tipo del operando izquierdo',
    field: 'Campo del operando izquierdo',
    value: 'Valor literal del operando izquierdo',
  },
  right: {
    title: 'Operando derecho',
    kind: 'Tipo del operando derecho',
    field: 'Campo del operando derecho',
    value: 'Valor literal del operando derecho',
  },
};

export const joinConditionCopy = { en, es };
export function useJoinConditionCopy(): JoinConditionCopy {
  return useApplicationLanguageStore((state) => joinConditionCopy[state.language]);
}
