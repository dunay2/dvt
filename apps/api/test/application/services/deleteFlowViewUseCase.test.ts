/** Exercise both sides of the working copy's compare-and-swap. */
import { describe, expect, it, vi } from 'vitest';

import {
  InvalidWorkspacePathError,
  type WorkspaceFileDeleteResult,
  type WorkspaceFileContent,
} from '../../../src/application/ports/workspaceFiles.js';
import { DeleteFlowViewUseCase } from '../../../src/application/services/deleteFlowViewUseCase.js';
import { namedFlowView, viewPath } from '../../fixtures/namedFlowView.js';

const scope = { tenantId: 'company', projectId: 'orders', environmentId: 'dev' };
const contentSha256 = 'a'.repeat(64);
const input = {
  path: viewPath,
  expectedRevision: { kind: 'content_sha256', value: contentSha256 },
} as const;

function fixture(result: WorkspaceFileDeleteResult = { kind: 'deleted' }): Readonly<{
  service: DeleteFlowViewUseCase;
  file: WorkspaceFileContent;
  getFileContent: ReturnType<typeof vi.fn>;
  deleteFileContent: ReturnType<typeof vi.fn>;
}> {
  const file = {
    content: namedFlowView(scope),
    contentSha256,
    path: viewPath,
    name: 'Índice de ventas.flow.json',
    language: 'json',
    lastModified: '2026-12-22',
  };
  const getFileContent = vi.fn().mockResolvedValue(file);
  const deleteFileContent = vi.fn().mockResolvedValue(result);
  const service = new DeleteFlowViewUseCase({ getFileContent, deleteFileContent });
  return { service, file, getFileContent, deleteFileContent };
}

describe('DeleteFlowViewUseCase', () => {
  it('passes the inspected identity to the same scoped write', async () => {
    const { service, getFileContent, deleteFileContent } = fixture();
    expect(await service.execute(scope, input)).toEqual({
      kind: 'deleted',
      path: viewPath,
      contentSha256,
    });
    expect(getFileContent).toHaveBeenCalledWith(scope, viewPath);
    expect(deleteFileContent).toHaveBeenCalledExactlyOnceWith(scope, input);
  });
  it('refuses a repository response for another identity', async () => {
    const { service, file, getFileContent, deleteFileContent } = fixture();
    getFileContent.mockResolvedValue({ ...file, path: 'views/other.flow.json' });
    await expect(service.execute(scope, input)).rejects.toBeInstanceOf(InvalidWorkspacePathError);
    expect(deleteFileContent).not.toHaveBeenCalled();
  });
  it('blocks a stale read even before parsing changed contents', async () => {
    const { service, file, getFileContent, deleteFileContent } = fixture();
    getFileContent.mockResolvedValue({ ...file, content: '', contentSha256: 'c'.repeat(64) });
    expect(await service.execute(scope, input)).toEqual({ kind: 'conflict' });
    expect(deleteFileContent).not.toHaveBeenCalled();
  });
  it.each([
    { kind: 'unchanged' },
    { kind: 'conflict', currentContentSha256: 'b'.repeat(64) },
  ] as const)('issues no receipt after %j under the workspace lock', async (result) => {
    const { service, deleteFileContent } = fixture(result);
    expect(await service.execute(scope, input)).toEqual({ kind: 'conflict' });
    expect(deleteFileContent).toHaveBeenCalledTimes(1);
  });
  it('propagates storage failures', async () => {
    const { service, deleteFileContent } = fixture();
    deleteFileContent.mockRejectedValue(new Error('File unavailable'));
    await expect(service.execute(scope, input)).rejects.toThrow('File unavailable');
  });
});
