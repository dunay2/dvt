// @vitest-environment jsdom
import { act } from 'react';
import { fireEvent, screen } from '@testing-library/dom';
import { expect, it, vi } from 'vitest';
import { createAppServicesTestOverrides } from '../../../testing/appServicesTestDoubles';
import { withTestQueryClient, waitForReactQuery } from '../../../testing/reactQueryHarness';
import { AppServicesProvider } from '../../services/AppServicesContext';
import { WorkspaceFileRevisionConflictError } from '../../services/workspace/workspaceErrors';
import { ProjectArtifactEditor } from './ProjectArtifactEditor';
import { resolveProjectManagementCopy } from './projectManagementCopy';

const copy = resolveProjectManagementCopy('en');
const file = {
  path: 'docs/guide.md',
  name: 'guide.md',
  language: 'markdown',
  content: 'old',
  contentSha256: 'a'.repeat(64),
  lastModified: '',
};

it('saves against the opened digest and preserves the draft when another user edits the file', async () => {
  const saveFileContent = vi
    .fn()
    .mockRejectedValue(new WorkspaceFileRevisionConflictError(file.path));
  const onSaved = vi.fn();
  const view = await withTestQueryClient(
    <AppServicesProvider
      overrides={{
        ...createAppServicesTestOverrides(),
        workspaceFileContentCommand: { saveFileContent },
      }}
    >
      <ProjectArtifactEditor file={file} copy={copy} onSaved={onSaved} onClose={vi.fn()} />
    </AppServicesProvider>
  );
  try {
    const text = screen.getByLabelText<HTMLTextAreaElement>(copy.fileContents);
    await act(() => fireEvent.change(text, { target: { value: 'my draft' } }));
    await act(() => fireEvent.click(screen.getByRole('button', { name: copy.save })));
    await waitForReactQuery(() => screen.queryByRole('alert') != null);
    expect(saveFileContent).toHaveBeenCalledWith({
      path: file.path,
      content: 'my draft',
      expectedRevision: { kind: 'content_sha256', value: file.contentSha256 },
    });
    expect(screen.getByRole('alert').textContent).toBe(copy.artifactConflict);
    expect(text.value).toBe('my draft');
    expect(onSaved).not.toHaveBeenCalled();
  } finally {
    await view.cleanup();
  }
});
