/** Resolve operands through the shared relation index, including references to CTEs. */
import {
  indexSubstraitRelations,
  literalInputRelationIds,
  type SubstraitDocument,
} from '@dvt/substrait-analysis';

function* resolvedKinds(document: SubstraitDocument) {
  // The index requires both join operands and rejects dangling or cyclic references.
  const result = indexSubstraitRelations(document);
  if (!result.ok) throw result.error;
  const local = literalInputRelationIds(result.index);
  for (const [id, { relation, inputs }] of result.index.relations) {
    const kind = relation.relType.case;
    if (kind === 'set') {
      if (inputs.length < 2) throw new Error('A set operation requires at least two inputs.');
      if (local.has(id)) continue;
    }
    yield kind;
  }
}

export function classifyDvtRelationFamily(
  documents: Iterable<SubstraitDocument>
): Readonly<{ hasJoin: boolean; hasSet: boolean }> {
  const kinds = new Set([...documents].flatMap((document) => [...resolvedKinds(document)]));
  return { hasJoin: kinds.has('join') || kinds.has('cross'), hasSet: kinds.has('set') };
}
