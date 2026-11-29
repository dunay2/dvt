/** Owned concern: bind physical Canvas metadata to existing canonical JOIN operand types. */
import type { DvtSubstraitJoinDataType } from '@dvt/postgres-projection';
export { resolvePostgresInputDataType as resolveCanvasDvtJoinDataType } from '@dvt/postgres-projection';

export function hasCompatibleCanvasDvtJoinFields(
  left: readonly Readonly<{ joinDataType: DvtSubstraitJoinDataType | null }>[],
  right: readonly Readonly<{ joinDataType: DvtSubstraitJoinDataType | null }>[]
): boolean {
  const leftTypes = new Set(left.map((field) => field.joinDataType).filter((type) => type != null));
  return right.some((field) => field.joinDataType != null && leftTypes.has(field.joinDataType));
}

function comparableJoinName(name: string): string {
  return name.toLowerCase().replace(/[\s_-]+/gu, '');
}

function identifierBase(name: string): string {
  const comparable = comparableJoinName(name);
  if (comparable === 'id') return comparable;
  return comparable.replace(/^id|id$/u, '');
}

type NamedJoinField = Readonly<{ name: string; joinDataType: DvtSubstraitJoinDataType | null }>;

function findJoinFieldPair<Left extends NamedJoinField, Right extends NamedJoinField>(
  left: readonly Left[],
  right: readonly Right[],
  key: (name: string) => string
): Readonly<{ left: Left; right: Right }> | null {
  for (const leftField of left) {
    if (leftField.joinDataType == null) continue;
    const leftKey = key(leftField.name);
    const rightField = right.find(
      (field) => leftField.joinDataType === field.joinDataType && leftKey === key(field.name)
    );
    if (rightField != null) return { left: leftField, right: rightField };
  }
  return null;
}

/** Propose an editable pair using compatible types and unqualified field names. */
export function resolveCanvasDvtJoinFieldPair<
  Left extends NamedJoinField,
  Right extends NamedJoinField,
>(left: readonly Left[], right: readonly Right[]): Readonly<{ left: Left; right: Right }> | null {
  return (
    findJoinFieldPair(left, right, (name) => name) ??
    findJoinFieldPair(left, right, comparableJoinName) ??
    findJoinFieldPair(left, right, identifierBase) ??
    findJoinFieldPair(left, right, () => '')
  );
}
