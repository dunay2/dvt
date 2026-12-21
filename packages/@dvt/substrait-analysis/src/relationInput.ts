/**
 * Owned concern: distinguish an external Read from a validated row of literals.
 * @baseline ADR-0064: one plan and field identity sidecar.
 * @decision Only the exact literal contract can omit external publication evidence.
 * @consequence A forged source, owner or field binding cannot hide in a virtual row.
 */
import { SetRel_SetOp } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { isDvtSubstraitLiteralRowReadV1 } from '@dvt/contracts';

import { SubstraitAnalysisError } from './document.js';
import type { IndexedRelation, SubstraitRelationIndex } from './relationIndex.js';

export function isExternalReadRelation(entry: IndexedRelation): boolean {
  const { relType } = entry.relation;
  if (relType.case !== 'read') return false;
  if (relType.value.readType.case !== 'virtualTable') return true;
  if (isDvtSubstraitLiteralRowReadV1(relType.value, entry.binding, entry.fields)) return false;
  throw new SubstraitAnalysisError(
    'invalid_binding',
    'Invalid local literal row.',
    entry.binding.relationId
  );
}

function permitsLocalInputs(entry: IndexedRelation): boolean {
  const { relType } = entry.relation;
  if (relType.case === 'set') {
    return relType.value.op === SetRel_SetOp.UNION_ALL && entry.inputs.length >= 2;
  }
  if (entry.inputs.length !== 1) return false;
  return relType.case === 'reference' || relType.case === 'project';
}

function isLocalInput(entry: IndexedRelation, local: ReadonlySet<string>): boolean {
  if (entry.relation.relType.case === 'read') return !isExternalReadRelation(entry);
  return permitsLocalInputs(entry) && entry.inputs.every((id) => local.has(id));
}

/** Identify local value branches without deleting their set, field or reference identities. */
export function literalInputRelationIds(index: SubstraitRelationIndex): ReadonlySet<string> {
  const local = new Set<string>();
  for (const id of index.postorder) {
    if (isLocalInput(index.relations.get(id)!, local)) local.add(id);
  }
  return local;
}
