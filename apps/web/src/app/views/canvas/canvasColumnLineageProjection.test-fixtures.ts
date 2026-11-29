import { projectCanvasColumnLineage } from './canvasColumnLineageProjection';
import { projectCanvasGraphPresentation } from './canvasNodePresentationProjection';
import { CanvasPresentationAnalysis } from './canvasPresentationAnalysis';
import type { CanvasNodePresentationTruth } from '../../components/canvas/canvasNodePresentationTruth.contract';

export async function canvasGraphPresentations(
  graph: Parameters<typeof projectCanvasGraphPresentation>[0]
): Promise<ReadonlyMap<string, CanvasNodePresentationTruth>> {
  const analysis = new CanvasPresentationAnalysis();
  try {
    return await projectCanvasGraphPresentation(graph, analysis);
  } finally {
    analysis.dispose();
  }
}

export async function projectCanvasColumnLineageForGraph(
  args: Omit<Parameters<typeof projectCanvasColumnLineage>[0], 'presentations'>
) {
  const presentations = await canvasGraphPresentations(args);
  return projectCanvasColumnLineage({ ...args, presentations });
}
