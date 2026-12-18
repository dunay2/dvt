/** Project output names backwards along single-source field identities, without changing the editable name. */
import type { DvtSubstraitFieldBindingV1 as Field } from '@dvt/contracts';
import type { IndexedRelation } from '@dvt/substrait-analysis';
import type { RelationOutputSlot } from './canvasRelationOutputSchema';
function traceToRelation(field: Field, byId: ReadonlyMap<string, Field>, target: string) {
  const visited = new Set<string>();
  let current: Field | undefined = field;
  while (current && current.relationId !== target) {
    if (visited.has(current.fieldId) || !current.sourceFieldId) return;
    visited.add(current.fieldId);
    current = byId.get(current.sourceFieldId);
  }
  return current;
}
export function windowOutputAliases(fields: readonly Field[], root: string, target: string) {
  const byId = new Map(fields.map((field) => [field.fieldId, field]));
  const aliases = new Map<string, string>();
  const seen = new Set<string>();
  for (const output of fields) {
    if (output.relationId !== root || output.parentFieldId != null) continue;
    const source = traceToRelation(output, byId, target);
    if (!source) continue;
    if (seen.has(source.fieldId)) aliases.delete(source.fieldId);
    else if (output.displayName && output.displayName !== source.displayName)
      aliases.set(source.fieldId, output.displayName);
    seen.add(source.fieldId);
  }
  return aliases;
}

export type PresentedSlot = RelationOutputSlot & { readonly outputAlias?: string };
export function showWindowAliases(
  slots: readonly RelationOutputSlot[],
  {
    fields,
    root,
    target,
    inputCount,
  }: Readonly<{
    fields: readonly Field[];
    root: string;
    target: IndexedRelation;
    inputCount: number;
  }>
): readonly PresentedSlot[] {
  const rel = target.relation.relType;
  if (rel.case !== 'project') return slots;
  const aliases = windowOutputAliases(fields, root, target.binding.relationId);
  return slots.map((slot) => {
    const expression = rel.value.expressions[slot.slot - inputCount];
    if (expression?.rexType.case !== 'windowFunction' || !slot.output) return slot;
    const alias = aliases.get(slot.output.fieldId);
    return alias ? { ...slot, outputAlias: alias } : slot;
  });
}
