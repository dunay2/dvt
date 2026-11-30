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
