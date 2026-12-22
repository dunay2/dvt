import type {
  WorkspaceGraphAuthoringCanvasWorkspace,
  WorkspaceGraphAuthoringDraft,
} from '@dvt/contracts';
import { describe, expect, it, vi } from 'vitest';
import {
  buildCommandArgs,
  buildRecord,
  readBootstrappingSessionUpdate,
  type BuildCommandArgsResult,
} from './canvasCreateCanvasDocumentCommand.test.support';
import { serializeCanvasDraftAuthoringSignature } from './canvasDraftAuthoring';
import { createWritableCanvasAuthoringDraftReadModel } from './canvasDraftReadModel';
import { buildGraphDraftAuthority } from './canvasDraftRepository.test.fixtures';
import { describeFlowRemoval, removeConfirmedFlow } from './canvasProjectFlowRemoval';
import { executeDeleteCanvasDocumentCommand } from './canvasProjectCanvasLifecycleCommand';

function flow(id: string): WorkspaceGraphAuthoringCanvasWorkspace {
  return {
    canvas: { id, kind: 'transformation', title: 'Flow ' + id },
    nodeIds: [id],
    nodePositions: { [id]: { x: 30, y: 12 } },
    nodes: [
      {
        id,
        name: id,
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

function fixture(active = 'B', names = ['A', 'B', 'C']): WorkspaceGraphAuthoringDraft {
  return { ...flow(active), activeCanvasId: active, canvases: names.map(flow) };
}

function state(
  draft: WorkspaceGraphAuthoringDraft,
  revision = 'rev-1'
): ReturnType<typeof createWritableCanvasAuthoringDraftReadModel> {
  return createWritableCanvasAuthoringDraftReadModel(
    buildRecord({ draft, revision }),
    buildGraphDraftAuthority(draft.activeCanvasId)
  );
}

function command(): BuildCommandArgsResult & {
  request: Parameters<typeof executeDeleteCanvasDocumentCommand>[0];
} {
  const draft = fixture();
  const data = state(draft);
  const setup = buildCommandArgs({
    currentDraftPayload: draft,
    graphDraftQuery: { data, isPending: false, isError: false },
    lastSavedSignatureRef: { current: serializeCanvasDraftAuthoringSignature(draft) },
  });
  const confirmation = describeFlowRemoval(data.record!)!;
  return {
    ...setup,
    request: { ...setup.args, confirmation, restoreLayout: vi.fn(), stillCurrent: () => true },
  };
}

describe('project Flow removal policy', () => {
  it.each([
    ['A', 'B'],
    ['B', 'C'],
    ['C', 'B'],
  ])('restores the neighbour of %s without rewriting other workspaces', (active, successor) => {
    const draft = fixture(active);
    const original = structuredClone(draft);
    const record = buildRecord({ draft });
    const details = describeFlowRemoval(record)!;
    expect(details).toMatchObject({
      id: active,
      title: 'Flow ' + active,
      successorTitle: 'Flow ' + successor,
      count: 1,
      revision: record.revision,
    });
    const next = removeConfirmedFlow(record, details);
    expect(next).toEqual({
      ...flow(successor),
      activeCanvasId: successor,
      canvases: original.canvases?.filter((c) => c.canvas.id !== active),
    });
    expect(draft).toEqual(original);
  });

  it.each([
    fixture('B', ['B']),
    fixture('B', ['A', 'C']),
    fixture('B', ['A', 'B', 'B']),
    { ...fixture(), activeCanvasId: 'A' },
  ])('does not offer an unsafe removal', (draft) => {
    const record = buildRecord({ draft });
    const current = describeFlowRemoval(buildRecord({ draft: fixture() }))!;
    expect(removeConfirmedFlow(record, current)).toBeNull();
  });

  it('rejects a remaining instance that loses its producer, including an unplaced one', () => {
    const draft = fixture();
    const sibling = draft.canvases![0]!;
    sibling.nodes[0]!.definitionId = 'B';
    expect(describeFlowRemoval(buildRecord({ draft }))?.blocked).toBe('dependency');
  });

  it('preserves definitions in surviving Flow documents', () => {
    const draft = fixture();
    const sibling = draft.canvases![0]!;
    sibling.nodes.push(...draft.nodes);
    const record = buildRecord({ draft });
    expect(removeConfirmedFlow(record, describeFlowRemoval(record)!)?.canvases?.[0]).toEqual(
      sibling
    );
  });

  it('exposes generated source reconciliation before asking for a write', () => {
    const draft = fixture();
    const node = {
      ...draft.nodes[0]!,
      pluginId: 'dvt.warehouse-source',
      kind: 'dvt:source' as const,
      role: 'input' as const,
    };
    draft.nodes = [node];
    draft.canvases![1]!.nodes = [node];
    expect(describeFlowRemoval(buildRecord({ draft }))?.warehouseSources).toBe(true);
  });
});

describe('DeleteProjectCanvas', () => {
  it('saves the exact revision and only adopts the successor on acknowledgement', async () => {
    const { request, draftRepository, setDraftSession } = command();
    const next = fixture('C', ['A', 'C']);
    const remoteDraftState = state(next, 'rev-2');
    draftRepository.saveGraphDraft.mockResolvedValueOnce({
      outcome: 'saved',
      record: remoteDraftState.record,
      remoteDraftState,
    });
    const result = executeDeleteCanvasDocumentCommand(request);
    expect(setDraftSession).not.toHaveBeenCalled();
    expect(request.restoreLayout).not.toHaveBeenCalled();
    expect(await result).toBe(true);
    expect(draftRepository.saveGraphDraft).toHaveBeenCalledExactlyOnceWith({
      expectedRevision: 'rev-1',
      draft: next,
      idempotencyKey: expect.any(String),
    });
    expect(request.restoreLayout).toHaveBeenCalledExactlyOnceWith(next.nodePositions);
    expect(setDraftSession).toHaveBeenCalledTimes(1);
  });

  it.each(['id', 'revision', 'successorId', 'title'] as const)(
    'rejects changed confirmation field %s before persisting',
    async (field) => {
      const { request, draftRepository } = command();
      const confirmation = { ...request.confirmation, [field]: 'different' };
      expect(await executeDeleteCanvasDocumentCommand({ ...request, confirmation })).toBe(false);
      expect(draftRepository.saveGraphDraft).not.toHaveBeenCalled();
    }
  );

  it('refuses lost access, pending data and changes with no saved revision', async () => {
    const { request, draftRepository } = command();
    for (const patch of [
      { canPersistGraphDraft: false },
      { graphDraftQuery: { ...request.graphDraftQuery, isPending: true } },
      { graphDraftQuery: { ...request.graphDraftQuery, data: undefined } },
      { currentDraftPayload: fixture('A') },
      { lastSavedSignatureRef: { current: null } },
    ])
      expect(await executeDeleteCanvasDocumentCommand({ ...request, ...patch })).toBe(false);
    expect(draftRepository.saveGraphDraft).not.toHaveBeenCalled();
  });

  it('never applies a late receipt to another principal or project', async () => {
    const { request, draftRepository, draftQueryCache, setDraftSession } = command();
    const stillCurrent = vi.fn().mockReturnValueOnce(true).mockReturnValue(false);
    expect(await executeDeleteCanvasDocumentCommand({ ...request, stillCurrent })).toBe(false);
    expect(draftRepository.saveGraphDraft).toHaveBeenCalledTimes(1);
    expect(draftQueryCache.replaceRemoteDraftState).not.toHaveBeenCalled();
    expect(setDraftSession).not.toHaveBeenCalled();
    expect(request.restoreLayout).not.toHaveBeenCalled();
    expect(await executeDeleteCanvasDocumentCommand({ ...request, stillCurrent })).toBe(false);
    expect(draftRepository.saveGraphDraft).toHaveBeenCalledTimes(1);
  });

  it('keeps the previous viewport and signals a concurrent revision', async () => {
    const { request, draftRepository, setDraftSession } = command();
    const current = state(fixture('A'), 'rev-3');
    draftRepository.saveGraphDraft.mockResolvedValueOnce({
      outcome: 'conflict',
      current: current.record,
      remoteDraftState: current,
    });
    expect(await executeDeleteCanvasDocumentCommand(request)).toBe(false);
    expect(readBootstrappingSessionUpdate(setDraftSession).syncState).toBe('conflict');
    expect(request.restoreLayout).not.toHaveBeenCalled();
  });
});
