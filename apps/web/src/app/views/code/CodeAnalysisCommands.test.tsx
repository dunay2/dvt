// @vitest-environment jsdom
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { withTestQueryClient } from '../../../testing/reactQueryHarness';
import { useAuthorizationStore, DEFAULT_USER_PERMISSIONS } from '../../stores/authorizationStore';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { createCodeModelCommandsHarness } from './CodeModelCommands.test-support';

describe('standalone analysis commands in Code', () => {
  const h = createCodeModelCommandsHarness();
  const entry = {
    uniqueId: 'analysis.inline_code_demo.review',
    name: 'review',
    originalFilePath: 'analyses/review.sql',
    dependencyUniqueIds: ['model.inline_code_demo.ventas'],
  };
  const button = (): HTMLButtonElement | null | undefined =>
    h.ui?.container.querySelector<HTMLButtonElement>('[data-slot="code-compile-analysis"]');
  beforeEach(() => {
    h.reset();
    h.fixture.file = {
      ...h.fixture.file,
      path: 'inline_code_demo/analyses/review.sql',
      name: 'review.sql',
    };
    h.fixture.project.analysisFiles = [entry];
    h.compileAnalysis.mockReset();
    useAuthorizationStore.setState({
      userPermissions: { ...DEFAULT_USER_PERMISSIONS, canBrowseFiles: true },
    });
  });
  afterEach(h.cleanup);
  it('compiles on demand and displays only SQL and dependencies', async () => {
    h.compileAnalysis.mockImplementation(async (request) => ({
      status: 'compiled',
      result: {
        schemaVersion: 'dbt-compiled-analysis.v1',
        request,
        dependencyUniqueIds: entry.dependencyUniqueIds,
        compiledSql: 'select 42',
      },
    }));
    h.ui = await withTestQueryClient(h.render());
    expect(h.compileAnalysis).not.toHaveBeenCalled();
    expect(h.button('execute')).toBeNull();
    await act(async () => button()?.click());
    expect(h.compileAnalysis).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        fileSha256: h.fixture.file.contentSha256,
        originalFilePath: entry.originalFilePath,
        connectionId: 'warehouse',
      })
    );
    expect(document.body.textContent).toContain('select 42');
    expect(document.body.textContent).toContain('model.inline_code_demo.ventas');
    expect(h.preview).not.toHaveBeenCalled();
    expect(h.startRun).not.toHaveBeenCalled();
  });
  it.each(['pending', 'profile', 'permission'])(
    'prevents a read when %s is missing',
    async (reason) => {
      if (reason === 'pending') h.synchronized = false;
      if (reason === 'profile') h.fixture.project.capabilities.canPreview = false;
      if (reason === 'permission')
        useAuthorizationStore.setState({ userPermissions: DEFAULT_USER_PERMISSIONS });
      h.ui = await withTestQueryClient(h.render());
      expect(button()?.disabled).toBe(true);
      expect(h.compileAnalysis).not.toHaveBeenCalled();
    }
  );
  it('keeps late SQL out of another environment', async () => {
    let finish!: () => void;
    h.compileAnalysis.mockImplementation(
      (request) =>
        new Promise((resolve) => {
          finish = () =>
            resolve({
              status: 'compiled',
              result: {
                schemaVersion: 'dbt-compiled-analysis.v1',
                request,
                compiledSql: 'private late result',
                dependencyUniqueIds: [],
              },
            });
        })
    );
    h.ui = await withTestQueryClient(h.render());
    await act(async () => button()?.click());
    expect(button()?.disabled).toBe(true);
    h.scope = { ...h.scope, environmentId: 'another-env' };
    await h.ui.render(h.render());
    await act(async () => finish());
    expect(document.body.textContent).not.toContain('private late result');
  });
  it('localizes a safe compiler rejection', async () => {
    const initial = useApplicationLanguageStore.getState().language;
    try {
      useApplicationLanguageStore.setState({ language: 'es' });
      h.compileAnalysis.mockResolvedValue({ status: 'invalid' });
      h.ui = await withTestQueryClient(h.render());
      await act(async () => button()?.click());
      expect(h.ui.container.textContent).toContain('No se pudo compilar el análisis');
    } finally {
      await act(async () => useApplicationLanguageStore.setState({ language: initial }));
    }
  });
});
