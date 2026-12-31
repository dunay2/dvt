import type { WorkspaceGraphAuthoringCanvasWorkspace as Flow } from '@dvt/contracts';
import { describe, expect, it, vi } from 'vitest';
import { buildCommandArgs, buildRecord } from './canvasCreateCanvasDocumentCommand.test.support';
import { buildGraphDraftAuthority } from './canvasDraftRepository.test.fixtures';
import { serializeCanvasDraftAuthoringSignature } from './canvasDraftAuthoring';
import { createWritableCanvasAuthoringDraftReadModel } from './canvasDraftReadModel';
import { canvasDraftSession } from './canvasDraftSession';
import { describeDefinitions } from './canvasDefinitionRemoval';
import { executeDeleteCanvasDocumentCommand } from './canvasProjectCanvasLifecycleCommand';

function example(withModel = true): Flow {
  const nodes: Flow['nodes'] = [
    {
      id: 'products',
      name: 'Products',
      pluginId: 'dvt',
      kind: 'source',
      role: 'input',
      status: 'idle',
      tags: [],
    },
  ];
  if (withModel)
    nodes.push({
      id: 'm',
      name: 'Test',
      pluginId: 'dvt',
      kind: 'transform',
      role: 'transform',
      status: 'idle',
      tags: [],
    });
  return {
    canvas: { id: 'A', kind: 'transformation', title: 'Flow A' },
    nodeIds: nodes.map((n) => n.id),
    nodePositions: Object.fromEntries(nodes.map((n, i) => [n.id, { x: i * 50, y: 0 }])),
    nodes,
    edges: withModel
      ? [{ id: 'p-to-m', sourceId: 'products', targetId: 'm', relation: 'lineage' }]
      : [],
  };
}

function snapshot(
  active: Flow,
  revision = 'rev-1'
): ReturnType<typeof createWritableCanvasAuthoringDraftReadModel> {
  const sibling: Flow = {
    canvas: { ...active.canvas, id: 'B', title: 'Other Flow' },
    nodeIds: [],
    nodes: [],
    edges: [],
    nodePositions: {},
  };
  const draft = { ...active, activeCanvasId: 'A', canvases: [active, sibling] };
  const record = buildRecord({ revision, draft });
  return createWritableCanvasAuthoringDraftReadModel(record, buildGraphDraftAuthority('A'));
}

function setup(
  active = example(),
  id = 'm'
): ReturnType<typeof buildCommandArgs> & {
  request: Parameters<typeof executeDeleteCanvasDocumentCommand>[0] & {
    session: ReturnType<typeof canvasDraftSession.machine.bootstrap>;
  };
} {
  const data = snapshot(active);
  const record = data.record!;
  const session = canvasDraftSession.machine.bootstrap({
    remoteDraft: record,
    canonicalNodeIds: active.nodeIds,
    canonicalEdges: active.edges,
  });
  const result = buildCommandArgs({
    currentDraftPayload: record.draft,
    graphDraftQuery: { data, isPending: false, isError: false },
    lastSavedSignatureRef: { current: serializeCanvasDraftAuthoringSignature(record.draft) },
  });
  const confirmation = describeDefinitions(record).get(id)!;
  const request = {
    ...result.args,
    confirmation,
    session,
    restoreLayout: vi.fn(),
    stillCurrent: () => true,
  };
  return { ...result, request };
}

describe('protected project object deletion', () => {
  it('only publishes acknowledged removal and preserves the sibling and producer', async () => {
    const { request, draftRepository, setDraftSession, draftQueryCache } = setup();
    const saved = snapshot(example(false), 'rev-2');
    draftRepository.saveGraphDraft.mockResolvedValueOnce({
      outcome: 'saved',
      record: saved.record,
      remoteDraftState: saved,
    });
    const result = executeDeleteCanvasDocumentCommand(request);
    expect(setDraftSession).not.toHaveBeenCalled();
    expect(await result).toBe(true);
    expect(draftRepository.saveGraphDraft).toHaveBeenCalledExactlyOnceWith({
      expectedRevision: 'rev-1',
      draft: saved.record!.draft,
      idempotencyKey: expect.any(String),
    });
    expect(request.currentDraftPayload.nodes).toHaveLength(2);
    expect(request.restoreLayout).toHaveBeenCalledWith(saved.record!.draft.nodePositions);
    expect(setDraftSession).toHaveBeenCalledTimes(1);
    expect(draftQueryCache.refreshWorkspaceFilesAfterSourceRemoval).not.toHaveBeenCalled();
  });

  it('protects the source until its consumer is removed and refuses a stale draft', async () => {
    const blocked = setup(example(), 'products');
    expect(await executeDeleteCanvasDocumentCommand(blocked.request)).toBe(false);
    expect(blocked.draftRepository.saveGraphDraft).not.toHaveBeenCalled();
    const { request, draftRepository } = setup();
    for (const patch of [
      { session: { ...request.session, draftRevision: 'older' } },
      { currentDraftPayload: { ...request.currentDraftPayload, edges: [] } },
      { stillCurrent: () => false },
      { canPersistGraphDraft: false },
      { lastSavedSignatureRef: { current: null } },
    ])
      expect(await executeDeleteCanvasDocumentCommand({ ...request, ...patch })).toBe(false);
    expect(draftRepository.saveGraphDraft).not.toHaveBeenCalled();
  });

  it('allows another model to be retired while preserving a registered input edge without its card', async () => {
    const active = example();
    const [producer, consumer] = active.nodes;
    active.nodeIds = ['products', 'other'];
    active.nodePositions = { products: { x: 0, y: 0 }, other: { x: 80, y: 0 } };
    active.nodes = [producer!, { ...consumer!, id: 'other', name: 'Other' }, consumer!];
    const { request, draftRepository } = setup(active, 'other');
    const expected = {
      ...active,
      nodeIds: ['products'],
      nodePositions: { products: { x: 0, y: 0 } },
      nodes: [producer!, consumer!],
    };
    const saved = snapshot(expected, 'rev-2');
    draftRepository.saveGraphDraft.mockResolvedValueOnce({
      outcome: 'saved',
      record: saved.record,
      remoteDraftState: saved,
    });
    expect(await executeDeleteCanvasDocumentCommand(request)).toBe(true);
    const sent = draftRepository.saveGraphDraft.mock.calls[0]![0];
    expect(sent.draft.edges).toEqual(expected.edges);
    expect(sent.draft.nodes).toEqual(expected.nodes);
  });

  it('retains the registered model when the write is rejected', async () => {
    const { request, draftRepository, setDraftSession } = setup();
    draftRepository.saveGraphDraft.mockRejectedValueOnce(new Error('offline'));
    expect(await executeDeleteCanvasDocumentCommand(request)).toBe(false);
    expect(draftRepository.saveGraphDraft).toHaveBeenCalledTimes(1);
    expect(request.session.workingSet.visibleNodeIds).toEqual(['products', 'm']);
    expect(setDraftSession).not.toHaveBeenCalled();
    expect(request.restoreLayout).not.toHaveBeenCalled();
  });
});
