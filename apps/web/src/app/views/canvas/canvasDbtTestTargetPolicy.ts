/** Owned concern: resolve the canonical DBT model targets connected to a DBT test. */
import type { CanonicalEdge, CanonicalNode } from '../../types/canonical';
import { indexConnectedDbtResources } from './canvasDbtRelationCatalog';
import { readDbtModelAvailableColumnNames } from './canvasDbtModelColumns';
import { createDbtNodeAuthoringMetadata, isDbtCompatibleModel } from './canvasDbtAuthoringModel';
import { resolveDbtModelProjectionColumns } from './canvasDbtModelColumnAuthoring';

export function readEffectiveDbtModelColumnNames(args: {
  node: CanonicalNode | undefined;
  nodes: readonly CanonicalNode[];
  edges: readonly CanonicalEdge[];
}): readonly string[] {
  if (args.node == null || !isDbtCompatibleModel(args.node)) return [];

  return resolveDbtModelProjectionColumns(
    createDbtNodeAuthoringMetadata(args.node).projectionColumns,
    readDbtModelAvailableColumnNames({
      modelNode: args.node,
      nodes: args.nodes,
      edges: args.edges,
    })
  )
    .filter((column) => column.output)
    .map((column) => column.name);
}

export function resolveConnectedDbtTestTargets(args: {
  testNodeId: string;
  nodes: readonly CanonicalNode[];
  edges: readonly CanonicalEdge[];
}): readonly CanonicalNode[] {
  return indexConnectedDbtResources(args, 'test')(args.testNodeId);
}
