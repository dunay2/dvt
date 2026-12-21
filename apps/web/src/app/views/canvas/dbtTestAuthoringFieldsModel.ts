/** Owned concern: project connected DBT model targets and their columns for test authoring. */
import { selectConnectedDbtResource } from './canvasDbtRelationCatalog';
import { distinguishRelationLabels } from './canvasRelationLabels';
import type { CanonicalEdge, CanonicalNode } from '../../types/canonical';
import {
  readEffectiveDbtModelColumnNames,
  resolveConnectedDbtTestTargets,
} from './canvasDbtTestTargetPolicy';

export type DbtTestTargetOption = Readonly<{
  value: string;
  label: string;
}>;

export type DbtTestAuthoringFieldsModel = Readonly<{
  targetOptions: readonly DbtTestTargetOption[];
  selectedTargetModelId: string;
  columnOptions: readonly string[];
}>;

type BuildDbtTestAuthoringFieldsModelArgs = Readonly<{
  node: CanonicalNode;
  nodes: readonly CanonicalNode[];
  edges: readonly CanonicalEdge[];
  targetModelId: string;
}>;

export function buildDbtTestAuthoringFieldsModel(
  args: BuildDbtTestAuthoringFieldsModelArgs
): DbtTestAuthoringFieldsModel {
  const targetNodes = resolveConnectedDbtTestTargets({
    testNodeId: args.node.id,
    nodes: args.nodes,
    edges: args.edges,
  });
  const targetOptions = distinguishRelationLabels(
    targetNodes.map((node) => ({ value: node.id, label: node.name })),
    (item) => item.value
  );
  const target = selectConnectedDbtResource(targetNodes, args.targetModelId);

  return {
    targetOptions,
    selectedTargetModelId: target?.id ?? '',
    columnOptions: readEffectiveDbtModelColumnNames({
      node: target,
      nodes: args.nodes,
      edges: args.edges,
    }),
  };
}
