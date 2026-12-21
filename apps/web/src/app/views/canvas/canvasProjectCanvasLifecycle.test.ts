import { describe, expect, it, vi } from 'vitest';

import { WorkspaceRejection } from '../../ports/workspaceFailure';
import { serializeCanvasDraftAuthoringSignature } from './canvasDraftAuthoring';
import { createWritableCanvasAuthoringDraftReadModel } from './canvasDraftReadModel';
import { buildGraphDraftAuthority } from './canvasDraftRepository.test.fixtures';
import { buildCommandArgs, buildRecord } from './canvasCreateCanvasDocumentCommand.test.support';
import { executeSelectCanvasDocumentCommand } from './canvasProjectCanvasLifecycleCommand';

import type { WorkspaceGraphAuthoringDraft } from '@dvt/contracts';
import {
  buildDraftWithSelectedProjectCanvas,
  createProjectCanvasId,
} from './canvasProjectCanvasLifecycle';

function buildDraft(): WorkspaceGraphAuthoringDraft {
  return {
    canvas: {
      id: 'canvas-modeling',
      kind: 'transformation',
      title: 'Modeling',
    },
    activeCanvasId: 'canvas-modeling',
    canvases: [
      {
        canvas: {
          id: 'canvas-ingest',
          kind: 'transformation',
          title: 'Ingest',
        },
        nodeIds: [],
        nodePositions: {},
        nodes: [],
        edges: [],
      },
      {
        canvas: {
          id: 'canvas-modeling',
          kind: 'transformation',
          title: 'Modeling',
        },
        nodeIds: ['model_orders'],
        nodePositions: {
          model_orders: { x: 120, y: 80 },
        },
        nodes: [
          {
            id: 'model_orders',
            name: 'model_orders',
            pluginId: 'dvt',
            kind: 'transform',
            role: 'transform',
            status: 'idle',
            tags: [],
          },
        ],
        edges: [],
      },
    ],
    nodeIds: ['model_orders'],
    nodePositions: {
      model_orders: { x: 120, y: 80 },
    },
    nodes: [
      {
        id: 'model_orders',
        name: 'model_orders',
        pluginId: 'dvt',
        kind: 'transform',
        role: 'transform',
        status: 'idle',
        tags: [],
      },
    ],
    edges: [],
  };
}

describe('canvasProjectCanvasLifecycle', () => {
  it.each([
    ['confirmed', 'server', 'idle'],
    ['confirmed', 'network', 'idle'],
    ['position-only', 'server', 'idle'],
    ['edited', 'server', 'server'],
    ['unknown', 'server', 'server'],
    ['confirmed', 'conflict', 'conflict'],
    ['confirmed', 'forbidden', 'forbidden'],
  ] as const)(
    'preserves draft status (%s) after a %s failure opening a tab',
    async (baseline, reason, status) => {
      const draft = buildDraft();
      const record = buildRecord({ draft });
      const signature = serializeCanvasDraftAuthoringSignature(draft);
      const signatures = {
        confirmed: signature,
        edited: serializeCanvasDraftAuthoringSignature({
          ...draft,
          nodes: draft.nodes.map((node) => ({ ...node, name: 'previous_name' })),
        }),
        'position-only': serializeCanvasDraftAuthoringSignature({
          ...draft,
          nodePositions: { model_orders: { x: 1, y: 2 } },
        }),
        unknown: null,
      };
      const { args, draftRepository, setDraftSession, draftQueryCache, setDraftSaveStatus } =
        buildCommandArgs({
          currentDraftPayload: draft,
          lastSavedSignatureRef: { current: signatures[baseline] },
          graphDraftQuery: {
            data: createWritableCanvasAuthoringDraftReadModel(
              record,
              buildGraphDraftAuthority(null)
            ),
            isPending: false,
            isError: false,
          },
        });
      draftRepository.saveGraphDraft.mockRejectedValueOnce(
        new WorkspaceRejection(reason, 'Selection failed')
      );
      const restoreLayout = vi.fn();
      const selected = await executeSelectCanvasDocumentCommand({
        ...args,
        restoreLayout,
        canvasId: 'canvas-ingest',
      });
      expect(selected).toBe(false);
      expect(draftRepository.saveGraphDraft).toHaveBeenCalledOnce();
      expect(setDraftSaveStatus).toHaveBeenLastCalledWith(status);
      expect(restoreLayout).not.toHaveBeenCalled();
      expect(setDraftSession).not.toHaveBeenCalled();
      expect(draftQueryCache.replaceRemoteDraftState).not.toHaveBeenCalled();
      expect(args.lastSavedSignatureRef.current).toBe(signatures[baseline]);
    }
  );

  it('creates stable ASCII canvas ids from localized titles', () => {
    expect(
      createProjectCanvasId({
        canvas: { kind: 'transformation', title: 'Canvas de transformación' },
        existingIds: new Set(),
      })
    ).toBe('canvas-de-transformacion');
  });

  it('selects another canvas without losing the current active workspace graph', () => {
    const result = buildDraftWithSelectedProjectCanvas({
      currentDraft: buildDraft(),
      canvasId: 'canvas-ingest',
    });

    expect(result).toMatchObject({
      canvas: {
        id: 'canvas-ingest',
        title: 'Ingest',
      },
      activeCanvasId: 'canvas-ingest',
      nodeIds: [],
    });
    expect(
      result?.canvases?.find((canvas) => canvas.canvas.id === 'canvas-modeling')
    ).toMatchObject({
      nodeIds: ['model_orders'],
    });
  });
});
