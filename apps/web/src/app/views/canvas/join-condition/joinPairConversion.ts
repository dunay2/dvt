/** Convert an explicitly selected side using the provider's scalar cast admission. */
import {
  postgresEqualityComparisonKey,
  resolvePostgresFieldType,
  resolvePostgresScalarCast,
} from '@dvt/postgres-projection';
import { formulaFieldReference } from '../canvasDerivedOutputFormula';

type Field = Readonly<{ name: string; dataType: string }>;
export type JoinPairChoice = Readonly<{
  side?: 0 | 1;
  type?: string;
  formula: string;
}>;

export function joinPairChoices(
  left: Field | undefined,
  right: Field | undefined,
  provider: string | undefined
): readonly JoinPairChoice[] {
  if (provider !== 'postgres') return [];
  if (left == null || right == null) return [];
  const leftKey = postgresEqualityComparisonKey(resolvePostgresFieldType(left.dataType, true));
  const rightKey = postgresEqualityComparisonKey(resolvePostgresFieldType(right.dataType, true));
  if (leftKey == null || rightKey == null) return [];
  const names = [formulaFieldReference(left.name), formulaFieldReference(right.name)] as const;
  if (leftKey === rightKey) return [{ formula: names.join(' = ') }];
  const types = [left.dataType, right.dataType] as const;
  return ([0, 1] as const).flatMap((side) => joinPairCast(names, types, side));
}

function joinPairCast(
  names: readonly [string, string],
  types: readonly [string, string],
  side: 0 | 1
): readonly JoinPairChoice[] {
  const cast = resolvePostgresScalarCast(types[side], types[side === 0 ? 1 : 0]);
  if (cast == null) return [];
  const operands = [...names];
  operands[side] = `CAST(${names[side]} AS ${cast.sqlType})`;
  return [{ side, type: cast.sqlType, formula: operands.join(' = ') }];
}
