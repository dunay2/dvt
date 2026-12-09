/** Inspect the source binding, schema and output of a direct connected-field projection. */
import { readProjection } from './substraitFieldProjectionShape.js';
import { inspectProjectedFields } from './substraitProjectedFieldReader.js';
import type {
  DvtConnectedFieldNodeBinding,
  DvtConnectedFieldInspection,
  DvtConnectedFieldProjection,
  DvtSubstraitProjectionDraft,
} from './substraitProjectionReadModel.js';
import { findBindings, matchesNames, readFields } from './substraitProjectionSourceBindings.js';

function validNodes({ sourceNodeId, targetNodeId }: DvtConnectedFieldNodeBinding): boolean {
  return (
    sourceNodeId !== targetNodeId &&
    [sourceNodeId, targetNodeId].every((name) => name.length > 0 && name.trim() === name)
  );
}

function projectedSchema(
  draft: DvtSubstraitProjectionDraft,
  shape: NonNullable<ReturnType<typeof readProjection>>
): {
  source: Omit<DvtConnectedFieldProjection['source'], 'nodeId'>;
  outputs: DvtConnectedFieldProjection['outputs'];
} | null {
  const { project, read, names } = shape;
  const bindings = findBindings(draft, read.relation, project);
  if (!bindings || !matchesNames(bindings.targets, names)) return null;
  const sourceFields = readFields(read.relation, bindings.source);
  if (!sourceFields) return null;
  const emit = project.common!.emitKind;
  if (emit.case !== 'emit' || emit.value.outputMapping.length !== names.length) return null;
  const outputs = inspectProjectedFields({
    plan: draft.plan,
    project,
    sourceFields,
    targets: bindings.targets,
    mapping: emit.value.outputMapping,
  });
  if (!outputs) return null;
  return {
    source: {
      schema: read.schema,
      table: read.table,
      sourceRef: bindings.sourceRef,
      fields: sourceFields.map(({ binding, dataType }) => ({
        name: binding.displayName!,
        dataType,
      })),
    },
    outputs,
  };
}

export function inspectDvtConnectedFieldProjection(
  draft: DvtSubstraitProjectionDraft,
  nodes: DvtConnectedFieldNodeBinding
): DvtConnectedFieldInspection {
  if (!validNodes(nodes)) return { ok: false };
  const shape = readProjection(draft);
  if (!shape) return { ok: false };
  const schema = projectedSchema(draft, shape);
  if (!schema) return { ok: false };
  return {
    ok: true,
    projection: {
      targetNodeId: nodes.targetNodeId,
      source: { nodeId: nodes.sourceNodeId, ...schema.source },
      outputs: schema.outputs,
    },
  };
}
