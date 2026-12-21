// @vitest-environment jsdom
/** Save failures preserve user edits while publishing only bounded diagnostics. */
import { QueryClient, QueryObserver } from '@tanstack/react-query';
import { queryKeys } from '../../queries/queryKeys';
import { resolveCodeWorkbenchErrorPresentation } from '../code/codeWorkbenchErrorModel';
import { createCanvasDraftQueryCache } from './canvasDraftQueryCache';
import { describe, expect, it, vi } from 'vitest';
import { ApiError, type ApiErrorCategory } from '../../services/api/createApiClient';
import { buildDraftSaveDeniedResponse } from '../../services/workspace/workspaceGraphDraftProtocol.test.fixtures';
import { runCanvasDraftAutosaveEffect } from './canvasDraftAutosaveScheduling';
import type { DraftSaveStatus } from './canvasDraftLifecycle.types';
import { createDraftAttemptRefs } from './canvasDraftPersistenceRuntime';
import { createCanvasDraftRepository } from './canvasDraftRepository';
import {
  buildAuthoringDraft,
  buildAuthoringPort,
  WORKSPACE_SCOPE,
} from './canvasDraftRepository.test.fixtures';
import {
  performCanvasDraftSave,
  type PerformCanvasDraftSaveArgs,
} from './canvasDraftSaveExecution';
import type { CanvasDraftSession } from './canvasDraftSession';
import {
  deriveCanvasDraftStatusState,
  type CanvasDraftStatusState,
} from './canvasDraftStatusState';

function rejected(category: ApiErrorCategory, statusCode: number | null): ApiError {
  return new ApiError({
    message: 'private SQL statement',
    endpoint: '/private',
    statusCode,
    category,
    responseBody: { token: 'private token' },
  });
}

type SaveScenario = Readonly<{
  port: ReturnType<typeof buildAuthoringPort>;
  args: PerformCanvasDraftSaveArgs;
  status: () => DraftSaveStatus;
  session: () => CanvasDraftSession;
}>;

function setup(): SaveScenario {
  const port = buildAuthoringPort();
  let status: DraftSaveStatus = 'idle';
  let session: CanvasDraftSession = {
    syncState: 'editing',
    baseline: { record: null },
    draftRevision: 'rev-1',
    workingSet: { visibleNodeIds: ['orders'], visibleEdges: [], pendingExplicitNodeIds: [] },
  };
  const args: PerformCanvasDraftSaveArgs = {
    refs: createDraftAttemptRefs(),
    draftRepository: createCanvasDraftRepository(port),
    draftSession: session,
    currentDraftPayload: buildAuthoringDraft(),
    currentDraftPayloadSignature: 'edited',
    setDraftSession: (update) => {
      session = typeof update === 'function' ? update(session) : update;
    },
    setDraftSaveStatus: (update) => {
      status = typeof update === 'function' ? update(status) : update;
    },
    createDraftIdempotencyKey: () => 'first-edit',
    draftQueryCache: {
      fetchLatestRemoteDraftState: vi.fn(),
      fetchLatestRemoteDraft: vi.fn(),
      replaceRemoteDraftState: vi.fn(),
      refreshWorkspaceFilesAfterSourceRemoval: vi.fn(),
    },
    refreshWorkspaceFilesAfterSave: false,
  };
  return { args, port, session: () => session, status: () => status };
}

function holdSameDraft(state: SaveScenario): CanvasDraftStatusState {
  runCanvasDraftAutosaveEffect({
    ...state.args,
    draftSession: state.session(),
    graphDraftQuery: { isPending: false, isError: false, data: undefined },
    graphAuthorityQuery: { isPending: false, isError: false },
    canPersistGraphDraft: true,
    canPersistCurrentDraft: true,
  });
  return deriveCanvasDraftStatusState({ draftSaveStatus: state.status(), recoveryReason: null });
}

describe('draft failure diagnostics', () => {
  it.each([
    [rejected('unauthorized', 401), 'unauthorized'],
    [rejected('forbidden', 403), 'forbidden'],
    [rejected('client', 409), 'conflict'],
    [rejected('network', null), 'network'],
    [rejected('server', 503), 'server'],
    [rejected('response', 200), 'response'],
  ] as const)('settles one attempt and keeps the reason for %s', async (error, reason) => {
    const state = setup();
    const { args, port } = state;
    vi.mocked(port.saveGraphDraft).mockRejectedValueOnce(error);
    const attempt = performCanvasDraftSave(args);
    expect(performCanvasDraftSave(args)).toBe(attempt);
    await expect(attempt).resolves.toEqual({ outcome: 'failed', reason });
    const visible = holdSameDraft(state);
    expect(state.status()).toBe(reason);
    expect(visible).toMatchObject({ tone: 'danger', persistence: 'failed' });
    expect(visible.label).not.toContain('private');
    expect(state.session().workingSet).toBe(args.draftSession.workingSet);
    expect(state.session()).toMatchObject({ syncState: 'editing', draftRevision: 'rev-1' });
    expect(args.refs.confirmedSaveReceiptRef.current).toBeNull();
    expect(args.refs.saveDebounceTimerRef.current).toBeNull();
    expect(port.saveGraphDraft).toHaveBeenCalledTimes(1);
  });

  it('distinguishes a governed denied envelope from an unknown exception', async () => {
    const denied = setup();
    vi.mocked(denied.port.saveGraphDraft).mockResolvedValueOnce(
      buildDraftSaveDeniedResponse(WORKSPACE_SCOPE)
    );
    await expect(performCanvasDraftSave(denied.args)).resolves.toEqual({
      outcome: 'failed',
      reason: 'forbidden',
    });
    const unknown = setup();
    vi.mocked(unknown.port.saveGraphDraft).mockRejectedValueOnce(new Error('private failure'));
    await expect(performCanvasDraftSave(unknown.args)).resolves.toEqual({ outcome: 'failed' });
    expect(holdSameDraft(unknown).label).not.toContain('private');
    expect(holdSameDraft(denied).label).not.toBe(holdSameDraft(unknown).label);
  });

  it('keeps the canonical receipt when both active Code queries fail to refresh', async () => {
    const { args, port, status } = setup();
    const layout = 'tenant::project::dev';
    const keys = queryKeys.workspace.forLayout(layout);
    const client = new QueryClient();
    const requests = [keys.fileTree(), keys.fileContent('models/schema.yml')].map(
      (queryKey) =>
        new QueryObserver(client, {
          queryKey,
          retry: false,
          staleTime: Infinity,
          initialData: 'previous',
          queryFn: async () => {
            throw new Error('private read failure');
          },
        })
    );
    const unsubscribe = requests.map((observer) => observer.subscribe(() => undefined));
    try {
      const cache = createCanvasDraftQueryCache(client, layout, args.draftRepository);
      const save = performCanvasDraftSave({
        ...args,
        draftQueryCache: cache,
        refreshWorkspaceFilesAfterSave: true,
      });
      const result = await save;
      expect(result.outcome).toBe('saved');
      await vi.waitFor(() =>
        expect(requests.every((observer) => observer.getCurrentResult().isRefetchError)).toBe(true)
      );
      const messages = requests.map((observer, index) =>
        resolveCodeWorkbenchErrorPresentation({
          scope: index === 0 ? 'file-tree' : 'file-preview',
          error: observer.getCurrentResult().error,
        })
      );
      expect(messages.map((message) => message.kind)).toEqual([
        'workspace-tree-unavailable',
        'file-preview-unavailable',
      ]);
      expect(JSON.stringify(messages)).not.toContain('private');
      expect(args.refs.confirmedSaveReceiptRef.current?.result).toBe(result);
      expect(status()).toBe('saved');
      await expect(performCanvasDraftSave(args)).resolves.toBe(result);
      expect(port.saveGraphDraft).toHaveBeenCalledTimes(1);
    } finally {
      unsubscribe.forEach((stop) => stop());
      client.clear();
    }
  });

  it('does not publish an old failure over a new confirmed save', async () => {
    const { args, port, status } = setup();
    let fail!: (error: Error) => void;
    vi.mocked(port.saveGraphDraft).mockImplementationOnce(
      () =>
        new Promise((_, reject) => {
          fail = reject;
        })
    );
    const old = performCanvasDraftSave(args);
    const refs = args.refs;
    refs.saveAttemptGenerationRef.current++;
    refs.activeSaveAttemptRef.current?.settleStale();
    refs.activeSaveAttemptRef.current = null;
    const saved = await performCanvasDraftSave({
      ...args,
      currentDraftPayloadSignature: 'fresh',
      createDraftIdempotencyKey: () => 'second-edit',
    });
    fail(rejected('unauthorized', 401));
    await expect(old).resolves.toEqual({ outcome: 'stale' });
    expect(saved.outcome).toBe('saved');
    expect(status()).toBe('saved');
    expect(refs.confirmedSaveReceiptRef.current?.result).toBe(saved);
    expect(refs.lastFailedSignatureRef.current).toBeNull();
  });
});
