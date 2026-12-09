import type { DvtSubstraitJoinDataType } from '@dvt/postgres-projection';

import type { DvtSubstraitJoinPredicateOperand } from '../canvasDvtSubstraitJoinOperand';

export type SemanticWorkbenchJoinOperandDraft = Readonly<{
  kind: 'field' | 'literal';
  fieldId: string;
  rawValue: string;
}>;

export type SemanticWorkbenchJoinFieldOption = Readonly<{
  fieldId: string;
  label: string;
  dataType: DvtSubstraitJoinDataType;
}>;

export function defaultSemanticWorkbenchJoinLiteralValue(
  dataType: DvtSubstraitJoinDataType
): string {
  return dataType === 'bool' ? 'true' : '';
}

function parseJoinLiteral(
  dataType: DvtSubstraitJoinDataType,
  rawValue: string
): DvtSubstraitJoinPredicateOperand | null {
  if (dataType === 'string') {
    return { kind: 'literal', literal: { dataType: 'string', value: rawValue } };
  }
  if (dataType === 'bool') return booleanLiteral(rawValue);
  if (dataType === 'i64') {
    return /^-?\d+$/.test(rawValue)
      ? { kind: 'literal', literal: { dataType: 'i64', value: BigInt(rawValue) } }
      : null;
  }
  if (dataType === 'fp64') return floatingPointLiteral(rawValue);
  return dataType === 'precisionTimestampTz' ? timestampLiteral(rawValue) : null;
}

function booleanLiteral(rawValue: string): DvtSubstraitJoinPredicateOperand | null {
  if (rawValue !== 'true' && rawValue !== 'false') return null;
  return { kind: 'literal', literal: { dataType: 'bool', value: rawValue === 'true' } };
}

function floatingPointLiteral(rawValue: string): DvtSubstraitJoinPredicateOperand | null {
  const value = Number(rawValue);
  return rawValue.trim().length > 0 && Number.isFinite(value)
    ? { kind: 'literal', literal: { dataType: 'fp64', value } }
    : null;
}

function timestampLiteral(rawValue: string): DvtSubstraitJoinPredicateOperand | null {
  const milliseconds = Date.parse(rawValue);
  return Number.isFinite(milliseconds)
    ? {
        kind: 'literal',
        literal: {
          dataType: 'precisionTimestampTz',
          value: new Date(milliseconds).toISOString(),
        },
      }
    : null;
}

export function buildSemanticWorkbenchJoinOperand(args: {
  draft: SemanticWorkbenchJoinOperandDraft;
  dataType: DvtSubstraitJoinDataType;
}): DvtSubstraitJoinPredicateOperand | null {
  return args.draft.kind === 'field'
    ? { kind: 'field', sourceFieldId: args.draft.fieldId }
    : parseJoinLiteral(args.dataType, args.draft.rawValue);
}
