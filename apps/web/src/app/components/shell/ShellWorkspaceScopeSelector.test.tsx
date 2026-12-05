// @vitest-environment jsdom
import { fireEvent, getByRole } from '@testing-library/dom';
import React, { act } from 'react';
import { describe, expect, it, vi } from 'vitest';

import type { WorkspaceScopeSelectionPort } from '../../ports/workspaceScopeSelection';
import { AppServicesProvider } from '../../services/AppServicesContext';
import { createAppServicesTestOverrides } from '../../../testing/appServicesTestDoubles';
import { withTestQueryClient } from '../../../testing/reactQueryHarness';
import { resolveShellTopBarCopy } from './copy';
import { ShellWorkspaceScopeSelector } from './ShellWorkspaceScopeSelector';

describe('ShellWorkspaceScopeSelector', () => {
  it('keeps the active scope visible and the chosen scope available when the port rejects it', async () => {
    const active = { tenantId: 'tenant', projectId: 'a', environmentId: 'dev' };
    const other = { ...active, projectId: 'b', environmentId: 'qa' };
    const snapshot = {
      selectedScope: active,
      availableScopes: [active, other],
      targetAdapter: 'temporal',
      availableTargetAdapters: ['temporal'],
      status: 'selected',
    } as const;
    const selectWorkspaceScope = vi.fn<WorkspaceScopeSelectionPort['selectWorkspaceScope']>(
      (requestedScope) => ({
        status: 'rejected',
        reason: 'workspace_scope_unavailable',
        requestedScope,
        selectedScope: active,
      })
    );
    const mounted = await withTestQueryClient(
      <AppServicesProvider
        overrides={{
          ...createAppServicesTestOverrides(),
          workspaceScopeSelection: {
            getSelection: () => snapshot,
            subscribeSelection: () => () => undefined,
            selectWorkspaceScope,
          },
        }}
      >
        <ShellWorkspaceScopeSelector copy={resolveShellTopBarCopy('en')} projectLabel="a" />
      </AppServicesProvider>
    );
    try {
      const trigger = getByRole(mounted.container, 'button', { name: /Change workspace/ });
      await act(async () => fireEvent.click(trigger));
      const selector = getByRole(document.body, 'dialog', { name: 'Workspace context' });
      await act(async () =>
        fireEvent.change(getByRole(selector, 'combobox', { name: 'Project' }), {
          target: { value: 'b' },
        })
      );
      await act(async () =>
        fireEvent.click(getByRole(selector, 'button', { name: 'Open b in qa' }))
      );
      expect(selectWorkspaceScope).toHaveBeenCalledExactlyOnceWith(other);
      expect(trigger.textContent).toBe('a');
      expect(selector.isConnected).toBe(true);
      expect(getByRole(selector, 'alert').textContent).toContain('not available');
    } finally {
      await mounted.cleanup();
    }
  });
});
