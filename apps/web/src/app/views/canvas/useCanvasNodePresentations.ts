/** Keep semantic queries independent of Canvas geometry and discard obsolete completions. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { projectWorkspaceNodeInstanceEdges } from '@dvt/contracts';
import type { CanvasNodePresentationTruth } from '../../components/canvas/canvasNodePresentationTruth.contract';
import type { CanonicalNode } from '../../types/canonical';
import { CanvasPresentationAnalysis } from './canvasPresentationAnalysis';
import {
  canvasNodePresentationBase,
  pendingCanvasNodePresentation,
  type CanvasPresentationQuery,
} from './canvasNodePresentationBase';
import { projectCanvasGraphPresentation } from './canvasNodePresentationProjection';
import { canvasColumnTruth } from './canvasPresentationColumns';
import {
  retainUnchangedCards,
  samePresentationGraph,
  type CanvasPresentationPublication,
  type PresentationGraph,
} from './canvasPresentationRevision';

type CardValues = CanvasPresentationPublication['values'];

function initialTruth(
  node: CanonicalNode,
  graph: PresentationGraph,
  previous?: CanvasNodePresentationTruth
): CanvasNodePresentationTruth {
  const args = { ...graph, node };
  return node.role === 'input' && node.metadata?.transformAuthoring == null
    ? canvasNodePresentationBase(args)
    : pendingCanvasNodePresentation(args, previous);
}

function fillMissingCards(
  graph: PresentationGraph,
  retained: CardValues,
  fallback: (node: CanonicalNode) => CanvasNodePresentationTruth
): CardValues {
  return new Map(graph.nodes.map((node) => [node.id, retained.get(node.id) ?? fallback(node)]));
}

function unavailableCards(
  graph: PresentationGraph,
  retained: CardValues,
  error: unknown
): CardValues {
  const diagnostic = error instanceof Error ? error.message : 'Canonical field analysis failed.';
  return fillMissingCards(graph, retained, (node) => ({
    ...initialTruth(node, graph),
    columns: { ...canvasColumnTruth([], []), state: 'unavailable', diagnostic },
  }));
}

function queryCards(
  graph: PresentationGraph,
  retained: CardValues,
  analysis: CanvasPresentationAnalysis,
  publish: (result: CanvasPresentationPublication) => void
): () => void {
  const cancellation = new AbortController();
  const { signal } = cancellation;
  const ids = graph.nodes.map((node) => node.id);
  analysis.retain(new Set(ids));
  void projectCanvasGraphPresentation(
    graph,
    analysis,
    signal,
    ids.filter((id) => !retained.has(id)),
    retained
  )
    .catch((error: unknown) =>
      signal.aborted ? retained : unavailableCards(graph, retained, error)
    )
    .then((values) => {
      if (!signal.aborted) publish({ graph, values });
    });
  return () => cancellation.abort();
}

export function useCanvasNodePresentations(graph: PresentationGraph): CardValues {
  graph = { ...graph, edges: projectWorkspaceNodeInstanceEdges(graph.nodes, graph.edges) };
  const stable = useRef(graph);
  if (!samePresentationGraph(stable.current, graph)) stable.current = graph;
  const current = stable.current;
  const owner = useRef<CanvasPresentationAnalysis | null>(null);
  const [published, setPublished] = useState<CanvasPresentationPublication | null>(null);
  const latestPublished = useRef(published);
  latestPublished.current = published;
  const retained = useMemo(() => retainUnchangedCards(latestPublished.current, current), [current]);
  useEffect(() => {
    const analysis = (owner.current ??= new CanvasPresentationAnalysis());
    return queryCards(current, retained, analysis, setPublished);
  }, [current, retained]);
  useEffect(
    () => () => {
      owner.current?.dispose();
      owner.current = null;
    },
    []
  );
  return useMemo(() => {
    if (published?.graph === current) return published.values;
    return fillMissingCards(current, retained, (node) =>
      initialTruth(node, current, published?.values.get(node.id))
    );
  }, [current, published, retained]);
}

export function useCanvasNodePresentation(
  args: CanvasPresentationQuery
): CanvasNodePresentationTruth {
  const nodes = args.nodes.some((node) => node.id === args.node.id)
    ? args.nodes.map((node) => (node.id === args.node.id ? args.node : node))
    : [...args.nodes, args.node];
  return useCanvasNodePresentations({ nodes, edges: args.edges }).get(args.node.id)!;
}
