/** Match the authored read/output identities and each named physical field to its schema ordinal. */
import type {
  ProjectRel,
  ReadRel,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import type { DvtSubstraitFieldBindingV1, ConnectedSourceRef } from '@dvt/contracts';

import { inspectPostgresFieldType } from './postgresFieldPresentation.js';
import { sortedRelationFields } from './substraitFieldProjectionShape.js';
import type { DvtSubstraitProjectionDraft } from './substraitProjectionReadModel.js';

export function findBindings(
  { sidecar }: DvtSubstraitProjectionDraft,
  read: ReadRel,
  project: ProjectRel
): {
  sourceRef: ConnectedSourceRef;
  source: DvtSubstraitFieldBindingV1[];
  targets: DvtSubstraitFieldBindingV1[];
} | null {
  if (sidecar.relations.length !== 2) return null;
  const readAnchor = read.common!.relAnchor;
  const targetAnchor = project.common!.relAnchor;
  if (!distinctAnchors(readAnchor, targetAnchor)) return null;
  const source = sidecar.relations.find((item) => item.relAnchor === readAnchor);
  const target = sidecar.relations.find((item) => item.relAnchor === targetAnchor);
  if (source?.sourceRef?.connectionRef.provider !== 'postgres') return null;
  if (!target || target.sourceRef != null) return null;
  return {
    sourceRef: source.sourceRef,
    source: sortedRelationFields(sidecar, source.relationId),
    targets: sortedRelationFields(sidecar, target.relationId),
  };
}

function distinctAnchors(left: number | undefined, right: number | undefined): boolean {
  return left != null && right != null && left !== right;
}

export function matchesNames(
  fields: readonly DvtSubstraitFieldBindingV1[],
  names: readonly string[]
): boolean {
  if (fields.length !== names.length) return false;
  return fields.every(
    (field, ordinal) => field.outputOrdinal === ordinal && field.displayName === names[ordinal]
  );
}

export function readFields(
  read: ReadRel,
  fields: readonly DvtSubstraitFieldBindingV1[]
): { binding: DvtSubstraitFieldBindingV1; dataType: string }[] | null {
  if (fields.length === 0) return null;
  const schema = read.baseSchema!;
  const types = schema.struct?.types;
  if (types?.length !== fields.length || !matchesNames(fields, schema.names)) return null;
  const result = [];
  for (const [ordinal, binding] of fields.entries()) {
    const dataType = inspectPostgresFieldType(types[ordinal]!);
    if (!dataType) return null;
    result.push({ binding, dataType });
  }
  return result;
}
