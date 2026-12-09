/** Shared contract for inspecting a direct field projection over a named Read. */
import type {
  ProjectRel,
  ReadRel,
  Rel,
  RelRoot,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import type { DvtSubstraitAuthoringSidecarV1, DvtSubstraitFieldBindingV1 } from '@dvt/contracts';

import { hasCommonMetadata, hasPinnedPlanVersion } from './substraitJoinIdentity.js';
import type { DvtSubstraitProjectionDraft } from './substraitProjectionReadModel.js';

type NamedRead = ReadRel & { readType: Extract<ReadRel['readType'], { case: 'namedTable' }> };

export function readHasOnlyProjectionSemantics(read: ReadRel): read is NamedRead {
  if (!read.common || !read.baseSchema) return false;
  if (read.readType.case !== 'namedTable') return false;
  const modifiers = [
    read.common.emitKind.case,
    read.filter,
    read.bestEffortFilter,
    read.projection,
    read.advancedExtension,
    read.readType.value.advancedExtension,
  ];
  return !hasCommonMetadata(read.common) && modifiers.every((value) => value == null);
}

export function projectHasOnlyFieldSelection(project: ProjectRel): boolean {
  if (project.common?.emitKind.case !== 'emit') return false;
  return !hasCommonMetadata(project.common) && project.advancedExtension == null;
}

export function sortedRelationFields(
  sidecar: DvtSubstraitAuthoringSidecarV1,
  relationId: string
): DvtSubstraitFieldBindingV1[] {
  return sidecar.fields
    .filter((field) => field.relationId === relationId)
    .sort((left, right) => left.outputOrdinal - right.outputOrdinal);
}

function planRoot(draft: DvtSubstraitProjectionDraft): RelRoot | null {
  if (!hasPinnedPlanVersion(draft.plan) || draft.plan.relations.length !== 1) return null;
  const root = draft.plan.relations[0]!.relType;
  return root.case === 'root' ? root.value : null;
}

export function readProjection(draft: DvtSubstraitProjectionDraft): {
  project: ProjectRel;
  read: NonNullable<ReturnType<typeof connectedRead>>;
  names: string[];
} | null {
  const root = planRoot(draft);
  if (!root) return null;
  const input = root.input?.relType;
  if (input?.case !== 'project') return null;
  const project = input.value;
  if (!projectHasOnlyFieldSelection(project)) return null;
  const read = connectedRead(project.input);
  return read ? { project, read, names: root.names } : null;
}

function connectedRead(
  input: Rel | undefined
): { relation: NamedRead; schema: string; table: string } | null {
  const source = input?.relType;
  if (source?.case !== 'read' || !readHasOnlyProjectionSemantics(source.value)) return null;
  const relation = source.value;
  const names = relation.readType.value.names;
  if (names.length !== 2 || !names.every(Boolean)) return null;
  return { relation, schema: names[0]!, table: names[1]! };
}
