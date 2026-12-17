/** Reuse sidecar identity/aliases for the applied scalar tree and its field ordinals. */
import type {
  IndexedRelation,
  SubstraitDocument,
  SubstraitRelationIndex,
} from '@dvt/substrait-analysis';
import type { Rel } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { createCanvasFieldAliasLabels } from './canvasFieldAliasLabels';
import { relationAnchor } from './canvasRelationalTraversal';

function readNames(relation: Rel, alias?: string): readonly string[] {
  if (relation.relType.case !== 'read') return [];
  const names = relation.relType.value.baseSchema?.names ?? [];
  return alias ? names.map((name) => `${alias}.${name}`) : names;
}

export function createCanvasSemanticFieldNames(document: SubstraitDocument) {
  const relations = new Map(
    document.sidecar.relations.map((binding) => [binding.relationId, binding])
  );
  const fields = new Map(document.sidecar.fields.map((field) => [field.fieldId, field]));
  const aliases = new Map(
    document.sidecar.relations.map((binding) => [binding.relAnchor, binding.displayName])
  );
  const label = createCanvasFieldAliasLabels(
    (field) => (field.sourceFieldId == null ? undefined : fields.get(field.sourceFieldId)),
    (id) => relations.get(id)!.displayName
  );
  const names = new Map<number, { plain: string[]; qualified: string[] }>();
  for (const field of fields.values()) {
    if (field.parentFieldId != null) continue;
    const anchor = relations.get(field.relationId)!.relAnchor;
    const entry = names.get(anchor) ?? { plain: [], qualified: [] };
    entry.plain[field.outputOrdinal] = field.displayName ?? '—';
    entry.qualified[field.outputOrdinal] = label(field);
    names.set(anchor, entry);
  }
  return (relation: Rel, qualified = false): readonly string[] => {
    const anchor = relationAnchor(relation) ?? -1;
    const entry = names.get(anchor);
    if (entry != null) return qualified ? entry.qualified : entry.plain;
    return readNames(relation, qualified ? aliases.get(anchor) : undefined);
  };
}

/** A shared definition has one origin but distinct uses. Follow the immediate JOIN ports. */
function predicateQualifiers(input: IndexedRelation, index: SubstraitRelationIndex) {
  const aliases = new Map<string, string>();
  if (input.inputs.length !== 2) return aliases;
  const [left, right] = input.inputs.map((id) => index.relations.get(id)!.binding);
  if (!left || !right) return aliases;
  const distinct = left.displayName !== right.displayName;
  aliases.set(left.relationId, distinct && left.displayName ? left.displayName : 'L');
  aliases.set(right.relationId, distinct && right.displayName ? right.displayName : 'R');
  return aliases;
}

function repeatedNames(fields: IndexedRelation['fields']) {
  const seen = new Set<string>();
  const repeated = new Set<string>();
  for (const { displayName } of fields) {
    if (displayName == null) continue;
    if (seen.has(displayName)) repeated.add(displayName);
    seen.add(displayName);
  }
  return repeated;
}

export function predicateInputNames(
  input: IndexedRelation,
  index: SubstraitRelationIndex
): string[] {
  const fields = input.fields.filter((field) => field.parentFieldId == null);
  const repeated = repeatedNames(fields);
  const qualifiers = predicateQualifiers(input, index);
  const names: string[] = [];
  for (const field of fields) {
    const name = field.displayName;
    if (name == null) continue;
    const source = index.fields.get(field.sourceFieldId ?? '');
    const prefix = source && qualifiers.get(source.relationId);
    names[field.outputOrdinal] = prefix && repeated.has(name) ? `${prefix}.${name}` : name;
  }
  return names;
}
