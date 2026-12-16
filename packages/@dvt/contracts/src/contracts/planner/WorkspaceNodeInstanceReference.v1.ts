/**
 * Owned concern: Validate instance identities and the same-workspace references accepted in saved drafts.
 * @baseline ADR-0035: Validate instance references as part of the workspace graph draft.
 * @decision Resolve definitions in the same workspace and reject unsupported overrides.
 * @version 1.0.0
 */
import type { z } from 'zod';

import type { WorkspaceGraphAuthoringNode } from './WorkspaceGraphAuthoringDraft.v1.js';
import { hasValidInstancePublication } from './WorkspaceInstancePublication.v1.js';
import { hasValidInstanceSource } from './WorkspaceInstanceSource.v1.js';

export const WORKSPACE_NODE_INSTANCE_ERROR = {
  invalidReference: 'WORKSPACE_NODE_INSTANCE_REFERENCE_INVALID',
  configurationOverride: 'WORKSPACE_NODE_INSTANCE_CONFIGURATION_OVERRIDE',
} as const;

export class WorkspaceNodeInstanceError extends Error {
  readonly code = WORKSPACE_NODE_INSTANCE_ERROR.invalidReference;
  constructor(readonly nodeId: string) {
    super(WORKSPACE_NODE_INSTANCE_ERROR.invalidReference);
    this.name = 'WorkspaceNodeInstanceError';
  }
}

/** Read the single reference; sourceDefinitionId remains accepted for saved Source instances. */
export function workspaceNodeDefinitionId(
  node:
    | Readonly<{
        definitionId?: string | undefined;
        sourceDefinitionId?: string | undefined;
      }>
    | null
    | undefined
): string | undefined {
  return node?.definitionId ?? node?.sourceDefinitionId;
}

function matchesNodeKind(
  node: WorkspaceGraphAuthoringNode,
  definition: WorkspaceGraphAuthoringNode
): boolean {
  return (
    definition.role === node.role &&
    definition.kind === node.kind &&
    definition.pluginId === node.pluginId
  );
}

function validReferenceKind(node: WorkspaceGraphAuthoringNode): boolean {
  if (node.sourceDefinitionId != null) return node.role === 'input' && node.definitionId == null;
  return ['input', 'transform'].includes(node.role);
}

export function resolveDefinition<T extends WorkspaceGraphAuthoringNode>(
  node: T,
  nodes: ReadonlyMap<string, T>
): T {
  const definition = nodes.get(workspaceNodeDefinitionId(node)!);
  if (!definition || workspaceNodeDefinitionId(definition) != null)
    throw new WorkspaceNodeInstanceError(node.id);
  if (!validReferenceKind(node) || !matchesNodeKind(node, definition))
    throw new WorkspaceNodeInstanceError(node.id);
  return definition;
}

export function validateWorkspaceNodeInstances(
  nodes: readonly WorkspaceGraphAuthoringNode[],
  ctx: z.RefinementCtx,
  prefix: (string | number)[]
): void {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  nodes.forEach((node, index) => {
    if (!hasValidInstancePublication(node)) {
      ctx.addIssue({
        code: 'custom',
        path: [...prefix, 'nodes', index, 'instancePublication'],
        message: WORKSPACE_NODE_INSTANCE_ERROR.invalidReference,
      });
    }
    if (!hasValidInstanceSource(node, byId)) {
      ctx.addIssue({
        code: 'custom',
        path: [...prefix, 'nodes', index, 'instanceSource'],
        message: WORKSPACE_NODE_INSTANCE_ERROR.invalidReference,
      });
    }
    if (workspaceNodeDefinitionId(node) == null) return;
    try {
      resolveDefinition(node, byId);
    } catch {
      ctx.addIssue({
        code: 'custom',
        path: [
          ...prefix,
          'nodes',
          index,
          node.definitionId == null ? 'sourceDefinitionId' : 'definitionId',
        ],
        message: WORKSPACE_NODE_INSTANCE_ERROR.invalidReference,
      });
    }
    if (node.metadata !== undefined || node.path !== undefined) {
      ctx.addIssue({
        code: 'custom',
        path: [...prefix, 'nodes', index],
        message: WORKSPACE_NODE_INSTANCE_ERROR.configurationOverride,
      });
    }
  });
}
