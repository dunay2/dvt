// @vitest-environment jsdom
/** Exercise the real graph hook, workspace selection, API adapter, bearer refresh and cache. */
import { QueryClient } from '@tanstack/react-query';
import { act, type ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createAppServicesTestOverrides } from '../../testing/appServicesTestDoubles';
import { waitForReactQuery, withTestQueryClient } from '../../testing/reactQueryHarness';
import type { DbtProjectFilesAuthorityBinding } from '../ports/dbtProjectGraph';
import { AppServicesProvider } from '../services/AppServicesContext';
import { createApiClient } from '../services/api/createApiClient';
import { resolveApiBearerTokenForRequest } from '../services/api/apiAuthConfig';
import { createApiDbtProjectGraphQueryPort } from '../services/dbtProject/dbtProjectGraph.api';
import { createSessionContextPort } from '../services/session/sessionContextPort';
import { createWorkspaceScopeSelectionPort } from '../services/session/workspaceScopeSelectionPort';
import {
  installWorkspaceScopeHarness,
  buildWorkspaceScope,
  setWorkspaceScope,
  clearGrantedWorkspaceScope,
} from '../services/workspace/workspaceScope.test.harness';
import { useAuthorizationStore, DEFAULT_USER_PERMISSIONS } from '../stores/authorizationStore';
import { contextFixture } from '../views/code/codeWorkspaceFileContext.test-support';
import { useDbtProjectGraphQuery } from './dbtProjectQueries';

const api = 'http://api.example';
const a = buildWorkspaceScope();
const b = buildWorkspaceScope({
  projectId: 'project-b',
  tenantId: 'tenant-b',
  environmentId: 'env-b',
});
const first = contextFixture('select 1').project;
const second = contextFixture('select 2').project;
const binding = first.authorityBinding as DbtProjectFilesAuthorityBinding;
const initialAuth = useAuthorizationStore.getState();

function setReader(id: string | null, canBrowseFiles = true): void {
  useAuthorizationStore
    .getState()
    .setUserPermissions({ ...DEFAULT_USER_PERMISSIONS, canBrowseFiles }, id);
}

installWorkspaceScopeHarness();
beforeEach(() => {
  setWorkspaceScope(a);
  setReader('reader-a');
  vi.stubEnv('VITE_API_BEARER_TOKEN', 'session-token');
  vi.stubEnv('VITE_API_BEARER_TOKEN_REFRESH_URL', '');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  useAuthorizationStore.setState(initialAuth);
});

type PendingResponse = Readonly<{
  promise: Promise<Response>;
  finish: (response: Response) => void;
}>;

function deferredResponse(): PendingResponse {
  let finish!: (response: Response) => void;
  const promise = new Promise<Response>((resolve) => {
    finish = resolve;
  });
  return { promise, finish };
}

type GraphSession = Readonly<{
  mounted: Awaited<ReturnType<typeof withTestQueryClient>>;
  query: () => ReturnType<typeof useDbtProjectGraphQuery>;
  closeSecond: () => Promise<void>;
}>;

async function observeGraph(split = false): Promise<GraphSession> {
  const overrides = {
    ...createAppServicesTestOverrides(),
    sessionContext: createSessionContextPort(),
    workspaceScopeSelection: createWorkspaceScopeSelectionPort(),
    dbtProjectGraphQueryPort: createApiDbtProjectGraphQueryPort(createApiClient(api)),
  };
  let query!: ReturnType<typeof useDbtProjectGraphQuery>;
  function Probe(): null {
    query = useDbtProjectGraphQuery(binding);
    // Subscribe to every status transition, including a denied replacement query.
    void query.status;
    return null;
  }
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  const panels = (two: boolean): ReactElement => (
    <AppServicesProvider overrides={overrides}>
      <Probe />
      {two ? <Probe /> : null}
    </AppServicesProvider>
  );
  const mounted = await withTestQueryClient(panels(split), client);
  return { mounted, query: () => query, closeSecond: () => mounted.render(panels(false)) };
}

function itemAt<T>(items: readonly T[], index = 0): T {
  const value = items[index];
  if (value === undefined) throw new Error('Missing expected observation at ' + index);
  return value;
}

function expectSameWorkspace(url: string, init: RequestInit): void {
  const parameters = new URL(url).searchParams;
  const headers = new Headers(init.headers);
  expect([
    headers.get('X-Tenant-Id'),
    headers.get('X-Project-Id'),
    headers.get('X-Environment-Id'),
  ]).toEqual(['tenantId', 'projectId', 'environmentId'].map((key) => parameters.get(key)));
  expect(headers.get('X-Target-Adapter')).toBe('temporal');
}

type Dispatch = Readonly<{ url: string; init: RequestInit }>;
function delayedCredential(
  stage: 'initial' | 'retry'
): Readonly<{ pending: PendingResponse; requests: Dispatch[]; credentials: RequestInit[] }> {
  const refreshUrl = 'http://auth.example/refresh-' + stage;
  const pending = deferredResponse();
  const requests: Dispatch[] = [];
  const credentials: RequestInit[] = [];
  vi.stubEnv('VITE_API_BEARER_TOKEN_REFRESH_URL', refreshUrl);
  if (stage === 'initial') vi.stubEnv('VITE_API_BEARER_TOKEN', '');
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    if (url === refreshUrl) {
      credentials.push(init);
      return credentials.length === 1
        ? pending.promise
        : Response.json({ bearerToken: 'reader-b-token' });
    }
    requests.push({ url, init });
    if (stage === 'retry' && requests.length === 1) return new Response(null, { status: 401 });
    return Response.json(url.includes('project-b') ? second : first);
  });
  return { requests, credentials, pending };
}

const changes = {
  unmount: (mounted: GraphSession['mounted']) => mounted.render(null),
  logout: () => setReader(null, false),
  revoke: () => setReader('reader-a', false),
  scope: () => clearGrantedWorkspaceScope(),
  reader: () => setReader('reader-b'),
  workspace: () => setWorkspaceScope(b),
};

describe('ProjectDbtGraphFromFiles admission', () => {
  it.each(['initial', 'retry'] as const)(
    'pins the workspace while the %s credential is pending',
    async (stage) => {
      const { pending, credentials, requests } = delayedCredential(stage);
      const { mounted, query } = await observeGraph();
      try {
        await waitForReactQuery(() => credentials.length === 1);
        await act(async () => setWorkspaceScope(b));
        await waitForReactQuery(() => query().data?.analysisSha256 === second.analysisSha256);
        await act(async () => pending.finish(Response.json({ bearerToken: 'late-token' })));
        requests.forEach(({ url, init }) => expectSameWorkspace(url, init));
        expect(requests).toHaveLength(stage === 'retry' ? 2 : 1);
        expect(itemAt(credentials).signal?.aborted).toBe(true);
        expect(requests.at(-1)?.init.signal?.aborted).toBe(false);
        expect(query().data).toEqual(second);
        expect(await resolveApiBearerTokenForRequest()).not.toBe('late-token');
      } finally {
        await mounted.cleanup();
      }
    }
  );

  it.each([200, 401] as const)(
    'uses the single authorized refresh, including a final HTTP %s',
    async (status) => {
      const refreshUrl = 'http://auth.example/valid-' + status;
      const calls: Dispatch[] = [];
      const renewals: RequestInit[] = [];
      vi.stubEnv('VITE_API_BEARER_TOKEN_REFRESH_URL', refreshUrl);
      vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
        if (url === refreshUrl) {
          renewals.push(init);
          return Response.json({ bearerToken: 'fresh-token' });
        }
        calls.push({ url, init });
        if (calls.length === 1 || status === 401) return new Response(null, { status: 401 });
        return Response.json(first);
      });
      const { mounted, query } = await observeGraph();
      try {
        await waitForReactQuery(() => !query().isPending);
        expect(renewals).toHaveLength(1);
        expect(calls).toHaveLength(2);
        expect(itemAt(calls).url).toBe(itemAt(calls, 1).url);
        expect(calls.map(({ init }) => new Headers(init.headers).get('Authorization'))).toEqual([
          'Bearer session-token',
          'Bearer fresh-token',
        ]);
        for (const { url, init } of calls) {
          expectSameWorkspace(url, init);
          expect(init.signal).toBe(itemAt(renewals).signal);
          expect(init.signal?.aborted).toBe(false);
        }
        const cached = mounted.queryClient.getQueryCache().getAll();
        expect(cached).toHaveLength(1);
        expect(itemAt(cached).queryKey).toEqual(
          expect.arrayContaining([
            a.tenantId,
            a.projectId,
            a.environmentId,
            binding.canvasId,
            binding.authority.projectRoot,
            'temporal',
            { principalId: 'reader-a' },
          ])
        );
        if (status === 401)
          expect(query().error).toMatchObject({ statusCode: 401, category: 'unauthorized' });
        else expect(query().data).toEqual(first);
      } finally {
        await mounted.cleanup();
      }
    }
  );

  it('keeps the in-flight graph for the other panel until the last reader leaves', async () => {
    const pending = deferredResponse();
    const calls: RequestInit[] = [];
    vi.stubGlobal('fetch', async (_: string, init: RequestInit) => {
      calls.push(init);
      return pending.promise;
    });
    const { mounted, query, closeSecond } = await observeGraph(true);
    try {
      await waitForReactQuery(() => calls.length === 1);
      const active = itemAt(mounted.queryClient.getQueryCache().getAll());
      expect(active.getObserversCount()).toBe(2);
      await closeSecond();
      expect(active.getObserversCount()).toBe(1);
      expect(itemAt(calls).signal?.aborted).toBe(false);
      await act(async () => pending.finish(Response.json(first)));
      await waitForReactQuery(() => query().isSuccess);
      expect(query().data).toEqual(first);
      expect(calls).toHaveLength(1);
    } finally {
      await mounted.cleanup();
    }
  });

  it('withdraws cached data when file access is revoked and isolates a replacement user', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(Response.json(first))
      .mockResolvedValueOnce(Response.json(second));
    vi.stubGlobal('fetch', fetch);
    const { mounted, query } = await observeGraph();
    try {
      await waitForReactQuery(() => query().status === 'success', {
        description: 'first reader graph',
      });
      await act(async () => setReader('reader-a', false));
      await waitForReactQuery(() => query().status === 'error', {
        description: 'refused file access',
      });
      expect(query().data).toBeUndefined();
      expect(fetch).toHaveBeenCalledTimes(1);
      await act(async () => setReader('reader-b'));
      await waitForReactQuery(() => query().status === 'success', {
        description: 'replacement reader graph',
      });
      expect(query().data).toEqual(second);
      expect(fetch).toHaveBeenCalledTimes(2);
    } finally {
      await mounted.cleanup();
    }
  });

  it.each(['unmount', 'logout', 'revoke', 'scope', 'reader', 'workspace'] as const)(
    'discards a late successful graph on %s even when fetch ignores abort',
    async (action) => {
      const pending = deferredResponse();
      const calls: RequestInit[] = [];
      vi.stubGlobal('fetch', async (_: string, init: RequestInit) => {
        calls.push(init);
        return calls.length === 1 ? pending.promise : Response.json(second);
      });
      const { mounted, query } = await observeGraph();
      try {
        await waitForReactQuery(() => calls.length === 1);
        const firstQuery = itemAt(mounted.queryClient.getQueryCache().getAll());
        await act(async () => {
          await changes[action](mounted);
        });
        await act(async () => pending.finish(Response.json(first)));
        expect(itemAt(calls).signal?.aborted).toBe(true);
        expect(firstQuery.state.data).toBeUndefined();
        expect(firstQuery.state.error).toBeNull();
        if (action === 'reader' || action === 'workspace') {
          await waitForReactQuery(() => query().isSuccess);
          expect(query().data).toEqual(second);
        } else {
          expect(calls).toHaveLength(1);
          expect(query().data).toBeUndefined();
        }
      } finally {
        await mounted.cleanup();
      }
    }
  );
});
