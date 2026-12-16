/**
 * Owned concern: Persist only the disposition chosen for one native model, independently of its source.
 * @baseline ADR-0035: Keep instance publication in the versioned workspace graph draft.
 * @decision Validate the publication target independently of the model's source binding.
 * @version 1.0.0
 */
import { z } from 'zod';

import { DvtTransformResultTargetV1Schema } from './DvtTransformResultTarget.v1.js';
import type { WorkspaceGraphAuthoringNode as Node } from './WorkspaceGraphAuthoringDraft.v1.js';
import { DVT_TRANSFORM_MATERIALIZATIONS } from './WorkspaceGraphDvtNodeFieldPolicy.v1.js';

export const WorkspaceInstancePublicationSchema = z
  .object({
    materialized: z.enum(DVT_TRANSFORM_MATERIALIZATIONS),
    resultTarget: DvtTransformResultTargetV1Schema.optional(),
  })
  .strict()
  .refine((value) => value.materialized !== 'ephemeral' || value.resultTarget === undefined);

export function hasValidInstancePublication(node: Node): boolean {
  if (!node.instancePublication) return true;
  if (node.definitionId == null || node.role !== 'transform') return false;
  return node.pluginId === 'dvt' && ['transform', 'dvt:transform'].includes(node.kind);
}

export function instanceMetadata(
  metadata: Node['metadata'],
  publication: Node['instancePublication']
): Node['metadata'] {
  if (!metadata || !publication) return metadata;
  const config = metadata['config'];
  const current = config && typeof config === 'object' ? { ...config } : {};
  const next: Record<string, unknown> = { ...current, ...publication };
  if (!publication.resultTarget) delete next['resultTarget'];
  return { ...metadata, config: next };
}
