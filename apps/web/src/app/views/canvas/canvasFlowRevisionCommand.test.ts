/** Only clean, current, confirmed graph revisions can be versioned. */
import { describe, expect, it, vi } from 'vitest';
import {
  buildCommandArgs,
  buildRecord,
  buildEmptyDraft,
} from './canvasCreateCanvasDocumentCommand.test.support';
import { createWritableCanvasAuthoringDraftReadModel } from './canvasDraftReadModel';
import { buildGraphDraftAuthority } from './canvasDraftRepository.test.fixtures';
import { serializeCanvasDraftAuthoringSignature } from './canvasDraftAuthoring';
import { executeFlowRevision } from './canvasFlowRevisionCommand';

type Fixture = ReturnType<typeof buildCommandArgs> & {
  args: Parameters<typeof executeFlowRevision>[0];
  change: Parameters<typeof executeFlowRevision>[1];
};
function fixture(
  draft = buildEmptyDraft({ canvas: { id: 'a', title: 'Ventas', kind: 'graph' } })
): Fixture {
  const canvas = { ...draft.canvas, id: 'a' };
  const record = buildRecord({ draft });
  const setup = buildCommandArgs({
    currentDraftPayload: draft,
    graphDraftQuery: {
      data: createWritableCanvasAuthoringDraftReadModel(record, buildGraphDraftAuthority(null)),
      isPending: false,
      isError: false,
    },
    lastSavedSignatureRef: { current: serializeCanvasDraftAuthoringSignature(draft) },
  });
  const change = {
    kind: 'restore',
    flowId: 'a',
    flow: { ...draft, canvas },
    revision: record.revision,
  } as const;
  const args = { ...setup.args, restoreLayout: vi.fn() };
  return { ...setup, args, change };
}

describe('executeFlowRevision', () => {
  it('pins the requirement to the confirmed Flow and rejects a stale request', async () => {
    const draft = buildEmptyDraft({
      canvas: { id: 'a', title: 'Ventas', kind: 'graph' },
      nodeIds: ['quality', 'sales'],
      nodes: ['quality', 'sales'].map((id) => ({
        id,
        name: id,
        role: 'transform',
        kind: 'transform',
        pluginId: 'dvt',
        status: 'idle',
        tags: [],
      })),
      nodePositions: { quality: { x: 1, y: 1 }, sales: { x: 2, y: 1 } },
    });
    const { args, draftRepository } = fixture(draft);
    const change = {
      kind: 'requirement',
      flowId: 'a',
      revision: 'rev-1',
      publicationId: 'sales',
      predecessorId: 'quality',
      required: true,
    } as const;
    expect(await executeFlowRevision(args, { ...change, revision: 'old' }, () => true)).toBeNull();
    expect(draftRepository.saveGraphDraft).not.toHaveBeenCalled();
    await executeFlowRevision(args, change, () => true);
    expect(draftRepository.saveGraphDraft).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        expectedRevision: 'rev-1',
        draft: expect.objectContaining({
          canvas: expect.objectContaining({
            publicationRequirements: [{ publicationId: 'sales', requires: ['quality'] }],
          }),
        }),
      })
    );
  });
  it('saves against the reviewed revision and returns the confirmed one for Git', async () => {
    const { args, draftRepository, change } = fixture();
    expect(await executeFlowRevision(args, change, () => true)).toBe('rev-saved');
    expect(draftRepository.saveGraphDraft).toHaveBeenCalledWith(
      expect.objectContaining({ expectedRevision: 'rev-1' })
    );
    expect(args.restoreLayout).toHaveBeenCalledOnce();
  });
  it('refuses dirty, unauthorized, stale or inaccessible workspaces before transport', async () => {
    const { args, draftRepository, change } = fixture();
    expect(await executeFlowRevision(args, { ...change, revision: 'old' }, () => true)).toBeNull();
    expect(
      await executeFlowRevision({ ...args, canPersistGraphDraft: false }, change, () => true)
    ).toBeNull();
    expect(await executeFlowRevision(args, change, () => false)).toBeNull();
    args.lastSavedSignatureRef.current = 'other';
    expect(await executeFlowRevision(args, change, () => true)).toBeNull();
    expect(draftRepository.saveGraphDraft).not.toHaveBeenCalled();
  });
  it('rejects a local editor that has not adopted the confirmed server graph', async () => {
    const { args, draftRepository, change } = fixture();
    const local = {
      ...args.currentDraftPayload,
      canvas: { ...args.currentDraftPayload.canvas, title: 'Local' },
    };
    args.lastSavedSignatureRef.current = serializeCanvasDraftAuthoringSignature(local);
    expect(
      await executeFlowRevision({ ...args, currentDraftPayload: local }, change, () => true)
    ).toBeNull();
    expect(draftRepository.saveGraphDraft).not.toHaveBeenCalled();
  });
  it('does not publish an in-flight reply to another session', async () => {
    const { args, change, draftQueryCache } = fixture();
    const current = vi.fn().mockReturnValueOnce(true).mockReturnValue(false);
    expect(await executeFlowRevision(args, change, current)).toBeNull();
    expect(draftQueryCache.replaceRemoteDraftState).not.toHaveBeenCalled();
    expect(args.restoreLayout).not.toHaveBeenCalled();
  });
});
