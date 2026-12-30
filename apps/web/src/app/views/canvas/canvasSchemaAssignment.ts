/** Assign schema metadata once to the definition and project it onto each visible instance. */
import { workspaceNodeDefinitionId } from '@dvt/contracts';
import type { CanonicalNode } from '../../types/canonical';
import { isRecord } from '../../types/canonicalGuards';
import type { CanvasNodeDropState } from './canvasGraphHandlerContracts';
import { hasDbtCompatibilityMetadata } from './canvasDbtAuthoringModel';
import { canvasDraftSessionWorkingSet } from './canvasDraftSessionWorkingSet';

function record(value: unknown) {
  return isRecord(value) ? value : {};
}

function assignSchema(target: CanonicalNode, schema: string): CanonicalNode {
  const metadata = record(target.metadata);
  const updated: Record<string, unknown> = {
    ...metadata,
    schema,
    config: { ...record(metadata.config), schema },
  };
  if (hasDbtCompatibilityMetadata(target))
    updated.dbt = { ...record(metadata.dbt), schemaName: schema };
  return { ...target, metadata: updated };
}

export function assignCanvasSchema(
  { canonicalNodesById, draftSession, nodes }: CanvasNodeDropState,
  nodeId: string,
  name: string
) {
  const definition = (id: string) => workspaceNodeDefinitionId(canonicalNodesById.get(id)) ?? id;
  const definitionId = definition(nodeId);
  const target =
    draftSession.localNodeCatalog?.[definitionId] ?? canonicalNodesById.get(definitionId);
  if (!target) return { outcome: 'missing' } as const;
  const schema = name.trim();
  if (!schema) return { outcome: 'empty' } as const;
  const updated = assignSchema(target, schema);
  return {
    outcome: 'assigned',
    schema,
    name: target.name,
    nodes: nodes.map((node) =>
      definition(node.id) === definitionId
        ? { ...node, data: { ...node.data, metadata: updated.metadata } }
        : node
    ),
    draftSession: canvasDraftSessionWorkingSet.updateNodeDefinition(draftSession, updated),
  } as const;
}
