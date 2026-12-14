/**
 * Owned concern: select and lay out the shared canonical semantic graph projection.
 * @baseline ADR-0064: Substrait remains the semantic graph authority.
 * @decision Carry expression locations separately from public field identities.
 * @consequence Grouped detail can address hidden definitions without inventing output fields.
 * @version 1.0.0
 */
import { indexSubstraitRelations } from '@dvt/substrait-analysis';
import { Position, type Edge, type Node, type SmoothStepPathOptions } from '@xyflow/react';
import type { CanonicalNode } from '../../types/canonical';
import { decodeDvtSubstraitSemanticDocument } from './canvasDvtSubstraitSemanticDocument';
import { readDvtTransformAuthoringAuthority } from './canvasDvtTransformAuthoringAuthority';
import { relationalExpressionSlices } from './canvasRelationalExpressionSlice';
import { layoutSemanticExpressionGraph } from './semanticExpressionGraphLayout';
import { layoutGraph, routeEdgesByTransition } from './semanticWorkbenchLayout';
import { projectSemanticWorkbenchRelations } from './semanticWorkbenchRelations';

export type SemanticWorkbenchGroup = 'source' | 'condition' | 'transformation';

export type SemanticWorkbenchNodeData = Readonly<{
  label: string;
  semanticKind: 'group' | 'relation' | 'expression' | 'field' | 'literal';
  semanticGroup: SemanticWorkbenchGroup;
  relationKind?: 'read' | 'filter' | 'project' | 'join' | 'aggregate' | 'set' | 'unknown';
  detail: string;
  unavailable?: boolean;
  expression?: string;
  inputSummary?: string;
  outputSummary?: string;
  joinOperand?: Readonly<{
    joinRelationId: string;
    operand: 'left' | 'right';
  }>;
  joinConditionIndex?: number;
  fieldReference?: Readonly<{ fieldId: string; relationId: string; sourceFieldId?: string }>;
  fieldSelection?: 'input' | 'output';
  projectExpressionOrdinal?: number;
  projectExpressionRelationId?: string;
  fieldTargetRelationId?: string;
}>;

type SemanticWorkbenchEdgeData = Readonly<{
  semanticEdgeKind: 'relation' | 'expression';
}>;

type SemanticWorkbenchEdge = Edge<SemanticWorkbenchEdgeData, 'smoothstep'> & {
  pathOptions?: SmoothStepPathOptions;
};

export type SemanticWorkbenchGraph = Readonly<{
  nodes: Node<SemanticWorkbenchNodeData>[];
  edges: SemanticWorkbenchEdge[];
  relationCount: number;
  expressionCount: number;
  relationId: string;
}>;

export function projectSemanticWorkbenchGraph(
  transformNode: CanonicalNode,
  options: Readonly<{
    view?: 'complete' | 'relations' | 'relation-expressions' | 'unlaid';
    expressionRelationId?: string;
  }> = {}
): SemanticWorkbenchGraph {
  const graph = readWorkbenchGraph(transformNode);
  if (options.view === 'unlaid') return graph;
  if (options.view === 'relation-expressions')
    return expressionView(graph, options.expressionRelationId);
  return layoutWorkbench(graph, options.view === 'relations');
}

function layoutWorkbench(
  graph: SemanticWorkbenchGraph,
  relationsOnly: boolean
): SemanticWorkbenchGraph {
  const routed = routeEdgesByTransition(graph.nodes, graph.edges);
  if (!relationsOnly) return { ...graph, nodes: layoutGraph(graph.nodes, routed), edges: routed };
  const nodes = graph.nodes.filter((node) => node.data.semanticKind === 'relation');
  const edges = routed.filter((edge) => edge.data?.semanticEdgeKind === 'relation');
  return { ...graph, nodes: layoutGraph(nodes, edges, 'LR'), edges };
}

function expressionView(
  graph: SemanticWorkbenchGraph,
  relationId: string | undefined
): SemanticWorkbenchGraph {
  if (relationId == null) throw new Error('Expression view requires a selected relation identity.');
  const slice = relationalExpressionSlices(graph, new Set())(relationId);
  if (!slice.nodes.length)
    throw new Error('Selected relation does not own a projected scalar expression.');
  return layoutSemanticExpressionGraph({
    nodes: slice.nodes.map((node) => ({
      ...node,
      sourcePosition: Position.Top,
      targetPosition: Position.Bottom,
    })),
    edges: slice.edges.map((edge) => ({
      ...edge,
      pathOptions: { borderRadius: 8, offset: 16, stepPosition: 0.5 },
    })),
    relationCount: 0,
    expressionCount: slice.nodes.length,
    relationId,
  });
}

function readWorkbenchGraph(transformNode: CanonicalNode): SemanticWorkbenchGraph {
  const authority = readDvtTransformAuthoringAuthority(transformNode);
  if (authority == null) throw new Error('Semantic Workbench requires a DVT semantic authority.');
  const draft = decodeDvtSubstraitSemanticDocument(authority.semanticDocument);
  const checked = indexSubstraitRelations(draft);
  if (!checked.ok) throw checked.error;
  const { index } = checked;
  return projectSemanticWorkbenchRelations(
    draft,
    index.relations.get(index.rootId)!.relation,
    transformNode.id,
    index
  );
}
