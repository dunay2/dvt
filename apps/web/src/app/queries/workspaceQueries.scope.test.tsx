// @vitest-environment jsdom

/** Owned concern: prove workspace query caches isolate server-granted project scopes. */
import { act } from 'react';
import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';

import { createAppServicesTestOverrides } from '../../testing/appServicesTestDoubles';
import { waitForReactQuery, withTestQueryClient } from '../../testing/reactQueryHarness';
import type { SessionContextPort, WorkspaceScope } from '../ports/sessionContext';
import type { IWorkspaceFileHistoryQueryPort, IWorkspaceFilesQueryPort } from '../ports/workspace';
import { AppServicesProvider } from '../services/AppServicesContext';
import { queryKeys } from './queryKeys';
import {
  useWorkspaceFileContentQuery,
  useWorkspaceFileHistoryQuery,
  useWorkspaceFileTreeQuery,
  useWorkspaceFileVersionQueries,
} from './workspaceQueries';

const COLLIDING_PATH = 'models/orders.sql';

const PROJECT_A: WorkspaceScope = {
  tenantId: 'tenant',
  projectId: 'project-a',
  environmentId: 'dev',
  targetAdapter: 'temporal',
};

const PROJECT_B: WorkspaceScope = {
  tenantId: 'tenant',
  projectId: 'project-b',
  environmentId: 'stage',
  targetAdapter: 'temporal',
};

describe('workspace query scope isolation', () => {
  it('loads and caches independent file trees while switching A to B to A', async () => {
    let scope = PROJECT_A;
    const subscribers = new Set<() => void>();
    const sessionContext: SessionContextPort = {
      getWorkspaceScope: () => scope,
      getWorkspaceScopeSnapshot: () => scope,
      subscribeWorkspaceScope: (subscriber) => {
        subscribers.add(subscriber);
        return () => subscribers.delete(subscriber);
      },
      buildRunContext: () => {
        throw new Error('Run context is outside this query test.');
      },
    };
    const workspaceFilesQuery: IWorkspaceFilesQueryPort = {
      listFiles: vi.fn(async () => [
        {
          path: COLLIDING_PATH,
          name: 'orders.sql',
          kind: 'file' as const,
        },
      ]),
      getFileContent: vi.fn(async (path: string) => ({
        path,
        name: 'orders.sql',
        language: 'sql',
        content: `select '${scope.projectId}' as project_id`,
        contentSha256: scope.projectId === 'project-a' ? 'a'.repeat(64) : 'b'.repeat(64),
        lastModified: '2026-08-08T00:00:00.000Z',
      })),
    };
    let observedQuery: ReturnType<typeof useWorkspaceFileTreeQuery> | undefined;
    let observedContentQuery: ReturnType<typeof useWorkspaceFileContentQuery> | undefined;

    function Probe(): null {
      observedQuery = useWorkspaceFileTreeQuery();
      observedContentQuery = useWorkspaceFileContentQuery(COLLIDING_PATH);
      return null;
    }

    const mounted = await withTestQueryClient(
      <AppServicesProvider
        overrides={{
          ...createAppServicesTestOverrides(),
          sessionContext,
          workspaceFilesQuery,
        }}
      >
        <Probe />
      </AppServicesProvider>,
      new QueryClient({
        defaultOptions: {
          queries: { gcTime: Infinity, retry: false },
        },
      })
    );

    try {
      await waitForInitialWorkspaceScopeReads(() => ({
        tree: observedQuery,
        content: observedContentQuery,
      }));
      expect(subscribers.size).toBe(2);

      await act(async () => {
        scope = PROJECT_B;
        subscribers.forEach((subscriber) => subscriber());
      });
      await waitForReactQuery(
        () => observedContentQuery?.data?.content.includes('project-b') === true
      );

      await act(async () => {
        scope = PROJECT_A;
        subscribers.forEach((subscriber) => subscriber());
      });
      await waitForReactQuery(
        () => observedContentQuery?.data?.content.includes('project-a') === true
      );

      expect(workspaceFilesQuery.listFiles).toHaveBeenCalledTimes(3);
      expect(
        mounted.queryClient
          .getQueryCache()
          .getAll()
          .map((query) => query.queryKey)
      ).toContainEqual(queryKeys.workspace.forLayout('tenant::project-b::stage').fileTree());
      expect(
        mounted.queryClient.getQueryData(
          queryKeys.workspace.forLayout('tenant::project-a::dev').fileTree()
        )
      ).toEqual([expect.objectContaining({ path: COLLIDING_PATH })]);
      expect(
        mounted.queryClient.getQueryData(
          queryKeys.workspace.forLayout('tenant::project-b::stage').fileTree()
        )
      ).toEqual([expect.objectContaining({ path: COLLIDING_PATH })]);
      expect(
        mounted.queryClient.getQueryData(
          queryKeys.workspace.forLayout('tenant::project-a::dev').fileContent(COLLIDING_PATH)
        )
      ).toEqual(expect.objectContaining({ content: expect.stringContaining('project-a') }));
      expect(
        mounted.queryClient.getQueryData(
          queryKeys.workspace.forLayout('tenant::project-b::stage').fileContent(COLLIDING_PATH)
        )
      ).toEqual(expect.objectContaining({ content: expect.stringContaining('project-b') }));
    } finally {
      await mounted.cleanup();
    }
  });
});

const historyPage = Array.from({ length: 20 }, (_, ordinal) => ({
  path: COLLIDING_PATH,
  commitSha: ordinal.toString(16).padStart(40, '0'),
  shortSha: ordinal.toString(16),
  authorName: 'Test author',
  authoredAt: '2026-12-11T00:00:00.000Z',
  subject: `Commit ${ordinal}`,
}));

function FileHistorySummary(): JSX.Element {
  const { data } = useWorkspaceFileHistoryQuery(COLLIDING_PATH);
  return <output data-slot="history-summary">{data?.length}</output>;
}

function FileHistoryTimeline(): JSX.Element {
  const { pages } = useWorkspaceFileVersionQueries(COLLIDING_PATH, undefined);
  return (
    <>
      <output data-slot="history-timeline">{pages.data?.pages.flat().length}</output>
      <button type="button" onClick={() => void pages.fetchNextPage()}>
        More
      </button>
    </>
  );
}

it('reuses fresh history across surfaces while allowing invalidation and cursor paging', async () => {
  const overrides = createAppServicesTestOverrides();
  const older = { ...historyPage[0]!, commitSha: 'f'.repeat(40) };
  const getFileHistory = vi.fn(async (_path: string, before?: string) =>
    before === undefined ? historyPage : [older]
  );
  const workspaceFileHistoryQuery = { ...overrides.workspaceFileHistoryQuery!, getFileHistory };
  function surface(timeline: boolean): JSX.Element {
    return (
      <AppServicesProvider overrides={{ ...overrides, workspaceFileHistoryQuery }}>
        {timeline ? <FileHistoryTimeline /> : <FileHistorySummary />}
      </AppServicesProvider>
    );
  }
  const mounted = await withTestQueryClient(surface(false), new QueryClient());
  const readCount = (slot: string): string | null | undefined =>
    mounted.container.querySelector(`[data-slot="${slot}"]`)?.textContent;
  const scope = overrides.sessionContext!.getWorkspaceScopeSnapshot();
  const keys = queryKeys.workspace.forLayout(
    `${scope.tenantId}::${scope.projectId}::${scope.environmentId}`
  );
  try {
    await waitForReactQuery(() => readCount('history-summary') === '20');
    await mounted.render(surface(true));
    await waitForReactQuery(() => readCount('history-timeline') === '20');
    expect(getFileHistory).toHaveBeenCalledTimes(1);
    expect(getFileHistory).toHaveBeenCalledWith(COLLIDING_PATH, undefined, scope);
    await act(async () => {
      await mounted.queryClient.invalidateQueries({
        queryKey: keys.fileHistory(COLLIDING_PATH, ['pages']),
        exact: true,
      });
    });
    await act(async () => mounted.container.querySelector('button')?.click());
    await waitForReactQuery(() => readCount('history-timeline') === '21');
    expect(getFileHistory.mock.calls.map(([, before]) => before)).toEqual([
      undefined,
      undefined,
      historyPage.at(-1)?.commitSha,
    ]);
    await mounted.render(surface(false));
    await waitForReactQuery(() => readCount('history-summary') === '20');
    expect(getFileHistory).toHaveBeenCalledTimes(3);
  } finally {
    await mounted.cleanup();
  }
});

it('keeps fresh pages for the same file path separate across workspace scopes', async () => {
  const overrides = createAppServicesTestOverrides();
  const getFileHistory = vi.fn<IWorkspaceFileHistoryQueryPort['getFileHistory']>(
    async (_path, _before, scope) =>
      scope?.projectId === PROJECT_A.projectId ? historyPage : historyPage.slice(0, 1)
  );
  const workspaceFileHistoryQuery = { ...overrides.workspaceFileHistoryQuery!, getFileHistory };
  function summary(scope: WorkspaceScope): JSX.Element {
    const sessionContext = {
      ...overrides.sessionContext!,
      getWorkspaceScope: () => scope,
      getWorkspaceScopeSnapshot: () => scope,
    };
    return (
      <AppServicesProvider overrides={{ ...overrides, sessionContext, workspaceFileHistoryQuery }}>
        <FileHistorySummary />
      </AppServicesProvider>
    );
  }
  const mounted = await withTestQueryClient(summary(PROJECT_A), new QueryClient());
  try {
    await waitForReactQuery(() => mounted.container.textContent === '20');
    await mounted.render(summary(PROJECT_B));
    await waitForReactQuery(() => mounted.container.textContent === '1');
    await mounted.render(summary(PROJECT_A));
    await waitForReactQuery(() => mounted.container.textContent === '20');
    expect(getFileHistory.mock.calls.map(([, , scope]) => scope)).toEqual([PROJECT_A, PROJECT_B]);
  } finally {
    await mounted.cleanup();
  }
});

type WorkspaceScopeQueryReads = {
  tree: ReturnType<typeof useWorkspaceFileTreeQuery> | undefined;
  content: ReturnType<typeof useWorkspaceFileContentQuery> | undefined;
};

async function waitForInitialWorkspaceScopeReads(
  read: () => WorkspaceScopeQueryReads
): Promise<void> {
  await waitForReactQuery(() => {
    const queries = read();
    return (
      queries.tree?.data?.[0]?.path === COLLIDING_PATH &&
      queries.content?.data?.content.includes('project-a') === true
    );
  });
}
