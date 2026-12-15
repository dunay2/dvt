/** Stable Git paths and unambiguous labels across the project's Flows. */
import type { WorkspaceGraphAuthoringDraft as Draft } from '@dvt/contracts';
import { sha256HexUtf8 } from '@dvt/crypto';

export type Document = Pick<Draft, 'canvas' | 'nodes' | 'edges'>;
export const projectPath = 'raven/project.json';
export function modelPath(canvasId: string, nodeId: string): string {
  return 'raven/models/' + sha256HexUtf8(JSON.stringify([canvasId, nodeId])) + '.model.json';
}

export function documents(draft: Draft): Document[] {
  return draft.canvases?.length ? draft.canvases : [draft];
}
export function versionTargets(draft: Draft) {
  const targets = documents(draft).flatMap((doc) => {
    const id = doc.canvas.id ?? draft.activeCanvasId;
    if (!id) return [];
    return doc.nodes
      .filter((node) => node.kind === 'transform')
      .map((node) => ({
        id: node.id,
        canvasId: id,
        path: modelPath(id, node.id),
        label: node.name + ' · ' + doc.canvas.title,
      }));
  });
  const labels = new Map<string, number>();
  for (const row of targets) labels.set(row.label, (labels.get(row.label) ?? 0) + 1);
  return targets.map((row) =>
    labels.get(row.label) === 1
      ? row
      : {
          ...row,
          label:
            row.label + ' · ' + row.path.slice('raven/models/'.length, 'raven/models/'.length + 8),
        }
  );
}
