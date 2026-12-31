/**
 * Validate and address one complete, scoped Flow revision for native Git.
 * @baseline ADR-0060: Graph drafts own workspace authoring.
 * @decision Bind a complete Flow to its workspace scope and the Git path derived from its identity.
 * @version 1.0.0
 */
import { sha256HexUtf8 } from '@dvt/crypto';
import { z } from 'zod';

import {
  WorkspaceGraphAuthoringCanvasWorkspaceSchema,
  type WorkspaceGraphAuthoringCanvasWorkspace,
} from '../planner/WorkspaceGraphAuthoringDraft.v1.js';
import {
  WorkspaceGraphDraftScopeSchema,
  type WorkspaceGraphDraftScope,
} from '../planner/WorkspaceGraphDraft.v1.js';

export const FlowDocumentV1Schema = z
  .object({
    version: z.literal(1),
    scope: WorkspaceGraphDraftScopeSchema,
    flow: WorkspaceGraphAuthoringCanvasWorkspaceSchema,
  })
  .strict();

export type FlowDocumentV1 = z.infer<typeof FlowDocumentV1Schema>;

export function nativeFlowPath(canvasId: string): string {
  if (!canvasId.trim()) throw new Error('Empty Flow identity');
  return 'raven/flows/' + sha256HexUtf8(canvasId) + '.flow.json';
}

export function isNativeFlowPath(path: string): boolean {
  return /^raven\/flows\/[a-f0-9]{64}\.flow\.json$/.test(path);
}

export function readFlowDocument(
  content: string,
  scope: WorkspaceGraphDraftScope,
  path: string
): WorkspaceGraphAuthoringCanvasWorkspace {
  const { flow, scope: saved } = FlowDocumentV1Schema.parse(JSON.parse(content));
  const keys = ['tenantId', 'projectId', 'environmentId'] as const;
  if (keys.some((key) => saved[key] !== scope[key]) || nativeFlowPath(flow.canvas.id) !== path)
    throw new Error('Flow identity mismatch');
  return flow;
}
