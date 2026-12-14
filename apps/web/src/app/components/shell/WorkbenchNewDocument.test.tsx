// @vitest-environment jsdom
import { fireEvent, screen } from '@testing-library/dom';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toast } from 'sonner';
import { DEFAULT_USER_PERMISSIONS, useAuthorizationStore } from '../../stores/authorizationStore';
import {
  getCanvasDraftPresentationState,
  publishCanvasDraftPresentationState,
  resetCanvasDraftPresentationState,
} from '../../views/canvas/canvasDraftPresentationStore';
import { useCanvasWorkspaceMenuContributionStore as menu } from '../../views/canvas/canvasWorkspaceMenuContributionStore';
import { createShellTopBarHarness } from './ShellTopBar.test-support';
import { WorkbenchNewDocument } from './WorkbenchNewDocument';
import { WorkbenchActivation } from './workbenchContext';

describe('document creation while Canvas opens', () => {
  const ui = createShellTopBarHarness();
  const original = useAuthorizationStore.getState();
  const error = vi.fn();

  beforeEach(() => {
    error.mockClear();
    vi.spyOn(toast, 'error').mockImplementation(error);
    useAuthorizationStore
      .getState()
      .setUserPermissions(
        { ...DEFAULT_USER_PERMISSIONS, canEditEdges: true, canPersistGraphDraft: true },
        'user'
      );
  });
  afterEach(() => {
    act(() => {
      resetCanvasDraftPresentationState();
      menu.setState({ creation: null });
      useAuthorizationStore.setState(original);
    });
    vi.restoreAllMocks();
  });

  function show(active: 'sql' | 'canvas'): void {
    ui.root.render(
      <WorkbenchActivation.Provider
        value={(family, select) => {
          show(family);
          select?.();
        }}
      >
        <WorkbenchNewDocument active={active} onNewSheet={vi.fn()} />
      </WorkbenchActivation.Provider>
    );
  }

  async function requestModel(): Promise<void> {
    await act(async () => show('sql'));
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'New' })));
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Model' })));
    await act(async () => menu.getState().registerCreation({}));
  }

  function finishLoading(): void {
    publishCanvasDraftPresentationState({
      ...getCanvasDraftPresentationState(),
      routeState: 'ready',
      routeReadiness: { status: 'complete', detail: 'Ready' },
    });
  }

  it('closes the choices before navigating and focuses the name only after Canvas activation', async () => {
    let reveal: (() => void) | undefined;
    await act(async () =>
      ui.root.render(
        <WorkbenchActivation.Provider
          value={(_, select) => {
            reveal = select;
          }}
        >
          <WorkbenchNewDocument active="sql" onNewSheet={vi.fn()} />
        </WorkbenchActivation.Provider>
      )
    );
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'New' })));
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Canvas' })));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('textbox')).toBeNull();
    await act(async () => {
      show('canvas');
      reveal?.();
    });
    const input = screen.getByRole('textbox', { name: 'Canvas name' });
    expect(document.activeElement).toBe(input);
    expect(screen.getByRole('button', { name: 'Create' }).hasAttribute('disabled')).toBe(true);
    await act(async () => fireEvent.keyDown(input, { key: 'Escape' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('waits for the draft, then opens the catalogue once', async () => {
    await requestModel();
    expect(error).not.toHaveBeenCalled();
    const addModel = vi.fn();
    await act(async () => menu.getState().registerCreation({ addModel }));
    expect(addModel).not.toHaveBeenCalled();
    await act(async () => finishLoading());
    await act(async () => menu.getState().registerCreation({ addModel }));
    expect(addModel).toHaveBeenCalledExactlyOnceWith(screen.getByRole('button', { name: 'New' }));
  });

  it('ends a denied request without replaying it on a later permission change', async () => {
    await requestModel();
    expect(error).not.toHaveBeenCalled();
    await act(async () => finishLoading());
    expect(error).toHaveBeenCalledTimes(1);
    const addModel = vi.fn();
    await act(async () => menu.getState().registerCreation({ addModel }));
    expect(addModel).not.toHaveBeenCalled();
  });

  it('drops a pending choice on departure', async () => {
    await requestModel();
    await act(async () => show('sql'));
    const addModel = vi.fn();
    await act(async () => {
      show('canvas');
      menu.getState().registerCreation({ addModel });
      finishLoading();
    });
    expect(addModel).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
  });
});
