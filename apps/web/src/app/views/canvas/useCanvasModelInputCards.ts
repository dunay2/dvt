/** Own the visual-only compact preference for resolved Model dependencies. */
import { useCallback, useMemo, useState } from 'react';
import { readWorkspaceDbtModelReference } from '@dvt/contracts';
import type { CanvasShellGraph, CanvasShellPanels } from './canvasShell.types';
import type { CanonicalNode } from '../../types/canonical';
import type { GraphNodeInputResource } from '../../plugins/graph/graphNodeColumnContracts';
import { indexCanvasModelInputCards, projectCanvasModelInputNodes } from './canvasModelInputCards';
import { useWorkspaceDbtProjectContext } from '../code/useWorkspaceDbtProjectContext';
import { projectDbtProjectGraphToCanonicalCanvas } from './dbtProjectFileProjection';

function useReferencedModelInputs(nodes: readonly CanonicalNode[], projectRoot?: string) {
  const references = useMemo(
    () =>
      new Map(
        nodes.flatMap((node) => {
          const reference = readWorkspaceDbtModelReference(node);
          return reference == null ? [] : [[node.id, reference] as const];
        })
      ),
    [nodes]
  );
  const { projection } = useWorkspaceDbtProjectContext({
    enabled: references.size > 0,
    projectRoot,
  });
  return useMemo(() => {
    if (projection == null) return undefined;
    const { nodes: fileNodes, edges } = projectDbtProjectGraphToCanonicalCanvas(projection);
    const { inputsByModelId } = indexCanvasModelInputCards(fileNodes, edges);
    const result = new Map<string, readonly GraphNodeInputResource[]>();
    for (const [nodeId, reference] of references) {
      if (reference.canvasId !== projection.authorityBinding.canvasId) continue;
      const inputs = inputsByModelId.get(reference.uniqueId);
      if (inputs != null) result.set(nodeId, inputs);
    }
    return result;
  }, [projection, references]);
}

export function useCanvasModelInputCards({
  graph,
  panels,
  ownerKey,
  showLineage,
  projectRoot,
}: Readonly<{
  graph: CanvasShellGraph;
  panels: CanvasShellPanels;
  ownerKey: string | null;
  showLineage: boolean;
  projectRoot?: string;
}>) {
  const { inspectorGraphNodes, inspectorGraphEdges, inspectorNode, importedNodeFocusIds } = panels;
  const [expandedCanvases, setExpandedCanvases] = useState<ReadonlySet<string | null>>(
    () => new Set()
  );
  const active = !expandedCanvases.has(ownerKey);
  const toggle = useCallback(() => {
    setExpandedCanvases((current) => {
      const next = new Set(current);
      if (!next.delete(ownerKey)) next.add(ownerKey);
      return next;
    });
  }, [ownerKey]);
  const { inputsByModelId, compactSourceOwner } = useMemo(
    () => indexCanvasModelInputCards(inspectorGraphNodes, inspectorGraphEdges),
    [inspectorGraphNodes, inspectorGraphEdges]
  );
  const referencedInputs = useReferencedModelInputs(inspectorGraphNodes, projectRoot);
  return useMemo(() => {
    if (inputsByModelId.size === 0 && !referencedInputs?.size) return graph.nodesWithImpact;
    const protectedSources = new Set(importedNodeFocusIds);
    if (inspectorNode != null) protectedSources.add(inspectorNode.id);
    return projectCanvasModelInputNodes(graph.nodesWithImpact, {
      inputsByModelId,
      referencedInputs,
      compactSourceOwner,
      protectedSources,
      compaction: showLineage ? undefined : { active, toggle },
    });
  }, [
    graph.nodesWithImpact,
    active,
    compactSourceOwner,
    importedNodeFocusIds,
    inputsByModelId,
    inspectorNode,
    referencedInputs,
    showLineage,
    toggle,
  ]);
}
