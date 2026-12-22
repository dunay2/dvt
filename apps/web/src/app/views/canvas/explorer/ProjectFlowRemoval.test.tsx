// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest';
import { useApplicationLanguageStore } from '../../../stores/applicationLanguageStore';
import { InspectorDrafts, type DraftControllerState } from '../CanvasInspectorDrafts';
import type { FlowRemovalDetails } from '../canvasProjectFlowRemoval';
import { ProjectFlowRemoval, RemoveFlowAction } from './ProjectFlowRemoval';

const details: FlowRemovalDetails = {
  id: 'b',
  revision: 'rev-1',
  title: 'Ventas',
  count: 3,
  successorId: 'c',
  successorTitle: 'Clientes',
  warehouseSources: true,
  blocked: null,
};

describe('project explorer removal of the current Flow', () => {
  let host: HTMLDivElement;
  let root: Root;
  const execute = vi.fn();
  const drafts = new Map<string, DraftControllerState>();
  function render(
    patch: Partial<FlowRemovalDetails> = {},
    scope = 'dev',
    access = true,
    ownerId = 'owner'
  ): void {
    act(() =>
      root.render(
        <InspectorDrafts.Provider value={drafts}>
          <ProjectFlowRemoval
            scopeKey={scope}
            removal={
              access
                ? { ownerId, details: { ...details, ...patch }, definitions: new Map(), execute }
                : undefined
            }
          >
            <RemoveFlowAction id="b" />
          </ProjectFlowRemoval>
        </InspectorDrafts.Provider>
      )
    );
  }
  function button(slot: string): HTMLButtonElement {
    const element = document.querySelector<HTMLButtonElement>('[data-slot="' + slot + '"]');
    expect(element).not.toBeNull();
    return element!;
  }
  function open(): void {
    act(() => button('delete-flow').click());
  }
  beforeEach(() => {
    (
      globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true;
    useApplicationLanguageStore.setState({ language: 'es' });
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
    drafts.clear();
    execute.mockReset().mockResolvedValue(true);
  });
  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    useApplicationLanguageStore.setState({ language: 'en' });
  });
  it('names the scope, successor and warehouse declaration, focusing cancel', () => {
    render();
    open();
    const text = document.querySelector('[role="alertdialog"]')?.textContent;
    for (const word of ['Ventas', 'Clientes', '3', 'declaraciones', 'Git'])
      expect(text).toContain(word);
    expect(document.activeElement).toBe(button('cancel-deletion'));
    act(() => button('cancel-deletion').click());
    expect(document.querySelector('[role="alertdialog"]')).toBeNull();
    expect(execute).not.toHaveBeenCalled();
  });
  it('retains the original consent through rejection and does not carry it to another revision', async () => {
    execute.mockResolvedValue(false);
    render();
    open();
    await act(async () => button('confirm-deletion').click());
    expect(execute).toHaveBeenCalledExactlyOnceWith(details);
    expect(document.querySelector('[role="alert"]')?.textContent).toContain('eliminar');
    render({ revision: 'rev-2' });
    expect(document.querySelector('[role="alertdialog"]')).toBeNull();
  });
  it('does not confirm across workspaces, loss of access or pending inspector edits', () => {
    render();
    open();
    render({}, 'dev', true, 'other');
    expect(document.querySelector('[role="alertdialog"]')).toBeNull();
    open();
    render({}, 'prod');
    expect(document.querySelector('[role="alertdialog"]')).toBeNull();
    open();
    drafts.set('editing', {} as DraftControllerState);
    act(() => button('confirm-deletion').click());
    expect(document.querySelector('[role="alert"]')?.textContent).toContain('cambios');
    render({}, 'prod', false);
    expect(host.querySelector('button')).toBeNull();
    expect(execute).not.toHaveBeenCalled();
  });
  it('keeps focus inside one dialog when the command is temporarily unavailable during a delayed save', async () => {
    let settle!: (saved: boolean) => void;
    execute.mockImplementationOnce(
      () =>
        new Promise<boolean>((resolve) => {
          settle = resolve;
        })
    );
    render();
    open();
    const modal = document.querySelector('[role="alertdialog"]');
    act(() => button('confirm-deletion').click());
    render({}, 'dev', false);
    expect(document.querySelector('[role="alertdialog"]')).toBe(modal);
    expect(button('cancel-deletion').disabled).toBe(true);
    expect(button('confirm-deletion').disabled).toBe(true);
    act(() => button('confirm-deletion').click());
    expect(execute).toHaveBeenCalledTimes(1);
    render();
    await act(async () => settle(false));
    expect(document.querySelector('[role="alertdialog"]')).toBe(modal);
    expect(document.querySelector('[role="alert"]')?.textContent).toContain('eliminar');
    expect(button('cancel-deletion').disabled).toBe(false);
  });
  it.each(['last', 'dependency'] as const)('explains why removal is blocked for %s', (blocked) => {
    render({ blocked });
    expect(button('delete-flow').disabled).toBe(true);
    expect(button('delete-flow').title).not.toHaveLength(0);
    open();
    expect(document.querySelector('[role="alertdialog"]')).toBeNull();
  });
});
