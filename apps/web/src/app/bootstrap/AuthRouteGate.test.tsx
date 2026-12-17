// @vitest-environment jsdom

import { fireEvent } from '@testing-library/dom';
import React, { act } from 'react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { waitForReactQuery, withTestQueryClient } from '../../testing/reactQueryHarness';
import { useApplicationLanguageStore } from '../stores/applicationLanguageStore';
import { setBootstrapStepStatus, startBootstrapScreen } from './appBootstrapScreen';
import type { CreateProjectResponse } from '../services/projectOnboarding/projectOnboardingService';
import { activateProjectWorkspace } from '../services/projectOnboarding/activateProjectWorkspace';
import { resolveProtectedRouteSessionContext } from '../services/session/protectedRouteSessionContext';
import type { SessionContextPublication } from '../services/session/sessionContextPublication';
import AuthRouteGate, { AuthRouteSurface } from './AuthRouteGate';

vi.mock('../services/session/protectedRouteSessionContext', () => ({
  resolveProtectedRouteSessionContext: vi.fn(),
}));

vi.mock('../services/projectOnboarding/activateProjectWorkspace', () => ({
  activateProjectWorkspace: vi.fn(),
}));

vi.mock('../views/ProjectOnboardingView', () => ({
  default: ({
    onProjectCreated,
  }: {
    onProjectCreated: (
      response: CreateProjectResponse,
      signal: AbortSignal
    ) => Promise<void> | void;
  }) => (
    <button
      type="button"
      onClick={() => {
        void Promise.resolve(
          onProjectCreated(
            {
              project: {
                tenantId: 'tenant-1',
                projectId: 'orders',
                name: 'Orders',
                environmentIds: ['dev'],
              },
              defaultWorkspace: {
                tenantId: 'tenant-1',
                projectId: 'orders',
                projectName: 'Orders',
                environmentId: 'dev',
              },
            },
            new AbortController().signal
          )
        ).catch(() => undefined);
      }}
    >
      Create a project
    </button>
  ),
}));

function workspaceContextDeniedError(): unknown {
  return {
    endpoint: '/workspace/context',
    statusCode: 403,
    responseBody: {
      error: {
        type: 'forbidden',
        reason: 'workspace_context_not_granted',
      },
    },
  };
}

function installBootstrapScreen(): void {
  document.body.insertAdjacentHTML(
    'beforeend',
    '<div id="app-loading-screen" data-state="loading"></div>'
  );
  startBootstrapScreen();
  setBootstrapStepStatus({ step: 'hydrate', status: 'complete' });
  setBootstrapStepStatus({ step: 'services', status: 'complete' });
}

describe('AuthRouteGate project onboarding recovery', () => {
  let mounted: Awaited<ReturnType<typeof withTestQueryClient>> | null;

  beforeEach(() => {
    mounted = null;
    vi.mocked(resolveProtectedRouteSessionContext).mockReset();
    vi.mocked(activateProjectWorkspace).mockReset();
    vi.mocked(activateProjectWorkspace).mockResolvedValue({ assertCurrent: vi.fn() });
  });

  afterEach(async () => {
    if (mounted) {
      await mounted.cleanup();
    }

    document.getElementById('app-loading-screen')?.remove();
  });

  it('does not admit protected children without the owning gate provider', async () => {
    mounted = await withTestQueryClient(
      <AuthRouteSurface>
        <div>Protected route without admission</div>
      </AuthRouteSurface>
    );
    expect(mounted.container.textContent).toContain('Checking session');
    const original = useApplicationLanguageStore.getState().language;
    try {
      await act(() => useApplicationLanguageStore.setState({ language: 'es' }));
      expect(mounted.container.textContent).toContain('Comprobando sesión…');
    } finally {
      await act(() => useApplicationLanguageStore.setState({ language: original }));
    }
    expect(mounted.container.textContent).not.toContain('Protected route without admission');
    expect(resolveProtectedRouteSessionContext).not.toHaveBeenCalled();
  });

  it('uses project onboarding instead of a terminal workspace-denied screen', async () => {
    vi.mocked(resolveProtectedRouteSessionContext)
      .mockRejectedValueOnce(workspaceContextDeniedError())
      .mockResolvedValueOnce({ assertCurrent: vi.fn() });

    mounted = await withTestQueryClient(
      <MemoryRouter initialEntries={['/canvas']}>
        <AuthRouteGate>
          <div>Product shell</div>
        </AuthRouteGate>
      </MemoryRouter>
    );

    await waitForReactQuery(
      () => mounted?.container.textContent?.includes('Create a project') === true,
      {
        description: 'project onboarding recovery',
      }
    );
    expect(mounted.container.textContent).not.toContain('Workspace access required');

    await act(async () => {
      fireEvent.click(mounted?.container.querySelector('button') as HTMLButtonElement);
      await Promise.resolve();
    });

    await waitForReactQuery(
      () => mounted?.container.textContent?.includes('Product shell') === true,
      {
        description: 'protected product shell after project onboarding',
      }
    );
    expect(resolveProtectedRouteSessionContext).toHaveBeenCalledTimes(2);
    expect(activateProjectWorkspace).toHaveBeenCalledWith(
      {
        tenantId: 'tenant-1',
        projectId: 'orders',
        projectName: 'Orders',
        environmentId: 'dev',
      },
      expect.objectContaining({ apiClient: expect.any(Object) })
    );
  });

  it('releases the startup overlay while project onboarding owns protected recovery', async () => {
    installBootstrapScreen();
    vi.mocked(resolveProtectedRouteSessionContext).mockRejectedValueOnce(
      workspaceContextDeniedError()
    );

    mounted = await withTestQueryClient(
      <MemoryRouter initialEntries={['/canvas']}>
        <AuthRouteGate>
          <div>Product shell</div>
        </AuthRouteGate>
      </MemoryRouter>
    );

    await waitForReactQuery(
      () => document.getElementById('app-loading-screen')?.dataset.state === 'complete',
      {
        description: 'project onboarding bootstrap release',
      }
    );
  });

  it('keeps project onboarding mounted while activation is pending and after rejection', async () => {
    vi.mocked(resolveProtectedRouteSessionContext).mockRejectedValueOnce(
      workspaceContextDeniedError()
    );
    let rejectActivation: (reason: unknown) => void = () => undefined;
    vi.mocked(activateProjectWorkspace).mockImplementationOnce(
      () =>
        new Promise<SessionContextPublication>((_resolve, reject) => {
          rejectActivation = reject;
        })
    );

    mounted = await withTestQueryClient(
      <MemoryRouter initialEntries={['/canvas']}>
        <AuthRouteGate>
          <div>Product shell</div>
        </AuthRouteGate>
      </MemoryRouter>
    );

    await waitForReactQuery(
      () => mounted?.container.textContent?.includes('Create a project') === true,
      { description: 'project onboarding before activation' }
    );

    await act(async () => {
      fireEvent.click(mounted?.container.querySelector('button') as HTMLButtonElement);
      await Promise.resolve();
    });

    expect(activateProjectWorkspace).toHaveBeenCalledTimes(1);
    expect(mounted.container.textContent).toContain('Create a project');
    expect(mounted.container.textContent).not.toContain('Checking session');
    expect(mounted.container.textContent).not.toContain('Product shell');

    await act(async () => {
      rejectActivation(new Error('Workspace activation unavailable.'));
      await Promise.resolve();
    });

    await waitForReactQuery(
      () => mounted?.container.textContent?.includes('Create a project') === true,
      { description: 'project onboarding after activation rejection' }
    );
    expect(mounted.container.textContent).not.toContain('Product shell');
  });
});
