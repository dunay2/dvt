/**
 * Owned concern: prepare file-only producer discovery and private Model placement.
 * @baseline ADR-0064 / ADR-0069: accepted file publications remain the sole producer authority.
 * @decision Bind the selected revision while retaining the registry's assigned identities.
 * @consequence A private placement and its observed definition remain in the discardable draft.
 * @version 1.0.0
 */
import {
  readWorkspaceDbtModelReference,
  workspaceNodeDefinitionId,
  type DbtProjectGraphProjection,
  type DbtSelectedModelExecutionSql,
} from '@dvt/contracts';
import { jcsCanonicalize } from '@dvt/crypto';
import type { CanonicalNode } from '../../types/canonical';
import { createCanvasDbtModelDefinition } from './canvasDbtModelReference';
import { bindCanvasDbtOutput } from './canvasDbtModelOutputBinding';
import { createCanvasNodeInstance } from './canvasNodeInstance';
import type { ObserveCanvasDbtOutput } from '../../ports/dbtSelectedModelAnalysis';

export type CanvasDbtModelCompositionReference = Readonly<{
  sourceId: string;
  sourceSignature: string;
  node: CanonicalNode;
  definition: CanonicalNode;
  edges: readonly [];
  discovery?: CanvasDbtModelDiscovery;
}>;

export function canvasDbtModelCompositionSourceSignature(node: CanonicalNode): string {
  const reference = readWorkspaceDbtModelReference(node);
  if (reference == null || workspaceNodeDefinitionId(node) != null)
    throw new Error('A registered dbt Model publication is required.');
  const { observedOutput: _observation, ...declaredReference } = reference;
  return jcsCanonicalize({
    id: node.id,
    path: node.path ?? null,
    metadata: { ...node.metadata, dbtModelReference: declaredReference },
  });
}

/** Allocate only a placement; authority remains on the current registered file definition. */
export function prepareCanvasDbtModelCompositionReference(
  args: Readonly<{
    sourceId: string;
    nodes: readonly CanonicalNode[];
    receipt: DbtSelectedModelExecutionSql;
    discovery?: CanvasDbtModelDiscovery;
  }>
): CanvasDbtModelCompositionReference {
  const definition = args.nodes.find((node) => node.id === args.sourceId);
  if (definition == null) throw new Error('The registered dbt Model is unavailable.');
  const sourceSignature = canvasDbtModelCompositionSourceSignature(definition);
  if (args.discovery != null)
    requireCurrentDiscovery(args.discovery, sourceSignature, args.receipt.projectRevisionSha256);
  const observed = bindCanvasDbtOutput(definition, args.receipt);
  return {
    sourceId: definition.id,
    sourceSignature,
    definition: observed,
    node: createCanvasNodeInstance(observed, new Set(args.nodes.map((node) => node.name))),
    edges: [],
    ...(args.discovery == null ? {} : { discovery: args.discovery }),
  };
}

function requireCurrentDiscovery(
  discovery: CanvasDbtModelDiscovery,
  sourceSignature: string,
  revision: string
): void {
  if (discovery.projectRevisionSha256 !== revision)
    throw new Error('Discovered Model revision has changed.');
  if (canvasDbtModelCompositionSourceSignature(discovery.definition) !== sourceSignature)
    throw new Error('Discovered Model publication has changed.');
}

export type CanvasDbtModelDiscovery = Readonly<{
  definition: CanonicalNode;
  projectRevisionSha256: DbtProjectGraphProjection['projectRevision']['contentSetSha256'];
  analysisSha256: DbtProjectGraphProjection['analysisSha256'];
  projectRoot: string;
}>;

export type CanvasDbtModelPublication = Readonly<{
  projection: DbtProjectGraphProjection | undefined;
  refresh: () => Promise<DbtProjectGraphProjection | undefined>;
  observeOutput: ObserveCanvasDbtOutput | undefined;
}>;

export function discoverCanvasDbtModels(
  projection: DbtProjectGraphProjection | undefined,
  nodes: readonly CanonicalNode[]
): ReadonlyMap<string, CanvasDbtModelDiscovery> {
  const discovered = new Map<string, CanvasDbtModelDiscovery>();
  if (projection?.authorityBinding.authority.kind !== 'dbt-project-files') return discovered;
  const registered = new Set(
    nodes.flatMap((node) => {
      const ref = readWorkspaceDbtModelReference(node);
      return ref == null ? [] : [JSON.stringify([ref.canvasId, ref.uniqueId])];
    })
  );
  for (const model of projection.nodes) {
    if (registered.has(JSON.stringify([projection.authorityBinding.canvasId, model.uniqueId])))
      continue;
    try {
      const definition = createCanvasDbtModelDefinition(projection, model.uniqueId);
      discovered.set(definition.id, {
        definition,
        projectRevisionSha256: projection.projectRevision.contentSetSha256,
        analysisSha256: projection.analysisSha256,
        projectRoot: projection.authorityBinding.authority.projectRoot,
      });
    } catch {
      // The canonical factory denies unsupported, stale and unpublished project resources.
    }
  }
  return discovered;
}
