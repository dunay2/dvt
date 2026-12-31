/** Index native input identities in applied plans, staged operations and instance overrides. */
import {
  DVT_RELATIONAL_AUTHORING_DRAFT_METADATA_KEY,
  DvtRelationalAuthoringDraftV1Schema,
  type DvtSubstraitSemanticDocumentV1,
} from '@dvt/contracts';
import type { CanonicalNode } from '../../types/canonical';
import { readDvtTransformAuthoringAuthority } from './canvasDvtTransformAuthoringAuthority';
import {
  canvasPhysicalSourceReferenceKey,
  canvasSourceReferenceKey,
} from './canvasRelationalAnalysis';

type Consumers = { direct: Map<string, string>; physical: Map<string, string> };

function collectPlan(
  index: Consumers,
  node: CanonicalNode,
  document?: DvtSubstraitSemanticDocumentV1
): void {
  if (!document) return;
  for (const { producerRef, sourceRef } of document.sidecar.relations) {
    if (producerRef && producerRef.nodeId !== node.id)
      index.direct.set(producerRef.nodeId, node.name);
    if (sourceRef && node.role === 'transform')
      index.physical.set(canvasSourceReferenceKey(sourceRef), node.name);
  }
}

function collectPending(index: Consumers, node: CanonicalNode): void {
  const value = node.metadata?.[DVT_RELATIONAL_AUTHORING_DRAFT_METADATA_KEY];
  if (value == null) return;
  const draft = DvtRelationalAuthoringDraftV1Schema.parse(value);
  for (const source of draft.sources) {
    index.direct.set(source.sourceNodeId, node.name);
    collectPlan(index, node, source.semanticDocument);
  }
  for (const step of draft.operations) {
    collectPlan(index, node, step.semanticDocument);
    collectPlan(index, node, step.configurationDocument);
  }
}

function collectInputs(index: Consumers, node: CanonicalNode): void {
  if (node.instanceSource) index.direct.set(node.instanceSource.nodeId, node.name);
  if (!['dvt:source', 'dvt:transform'].includes(node.kind)) return;
  collectPlan(index, node, readDvtTransformAuthoringAuthority(node)?.semanticDocument);
  collectPending(index, node);
}

/** Only resolve physical reads against their own Flow. Propagate unreadable plans to the policy. */
export function semanticConsumers(nodes: readonly CanonicalNode[]): ReadonlyMap<string, string> {
  const index: Consumers = { direct: new Map(), physical: new Map() };
  for (const node of nodes) collectInputs(index, node);
  for (const node of nodes) {
    const key = canvasPhysicalSourceReferenceKey(node);
    const name = key == null ? undefined : index.physical.get(key);
    if (name !== undefined) index.direct.set(node.id, name);
  }
  return index.direct;
}
