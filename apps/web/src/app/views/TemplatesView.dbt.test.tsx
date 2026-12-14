// @vitest-environment jsdom
/** Verify the real template route, including confirmation and the guarded file write. */
import { fireEvent, within } from '@testing-library/dom';
import { act } from 'react';
import { MemoryRouter } from 'react-router';
import { expect, it, vi } from 'vitest';

import { createAppServicesTestOverrides } from '../../testing/appServicesTestDoubles';
import { withTestQueryClient } from '../../testing/reactQueryHarness';
import { createMockSessionContextPort } from '../../testing/runsPortDoubles';
import type { IWorkspaceFileContentCommandPort } from '../ports/workspace';
import { AppServicesProvider } from '../services/AppServicesContext';
import { WorkspaceFileRevisionConflictError } from '../services/workspace/workspaceErrors';
import TemplatesView from './TemplatesView';

it('finds dbt by path, preserves the edited binding and never overwrites an existing file', async () => {
  const path = 'dbt_project.yml';
  const saveFileContent = vi
    .fn<IWorkspaceFileContentCommandPort['saveFileContent']>()
    .mockRejectedValueOnce(new WorkspaceFileRevisionConflictError(path));
  const mounted = await withTestQueryClient(
    <AppServicesProvider
      overrides={{
        ...createAppServicesTestOverrides(),
        sessionContext: createMockSessionContextPort(),
        workspaceFileContentCommand: { saveFileContent },
      }}
    >
      <MemoryRouter>
        <TemplatesView />
      </MemoryRouter>
    </AppServicesProvider>
  );
  const ui = within(document.body);
  const field = (name: string): HTMLElement => ui.getByRole('textbox', { name });
  const change = async (name: string, value: string): Promise<void> => {
    await act(async () => {
      fireEvent.change(field(name), { target: { value } });
    });
  };
  const click = async (name: RegExp): Promise<void> => {
    await act(async () => {
      fireEvent.click(ui.getByRole('button', { name }));
    });
  };
  try {
    await change('Find templates', path);
    await click(/^Project configuration/);
    await change('Profile', 'ventas_dev');
    await click(/^Create project file$/);
    expect(field('File path')).toHaveProperty('value', path);
    expect(saveFileContent).not.toHaveBeenCalled();
    await click(/^Create file$/);
    expect(saveFileContent).toHaveBeenCalledWith({
      path,
      content: expect.stringMatching(/profile: ['"]ventas_dev['"]/),
      expectedRevision: { kind: 'absent' },
    });
    expect(field('Initial content')).toHaveProperty('value', expect.stringContaining('ventas_dev'));
    expect(ui.getByRole('alert')).toBeTruthy();
  } finally {
    await mounted.cleanup();
  }
});
