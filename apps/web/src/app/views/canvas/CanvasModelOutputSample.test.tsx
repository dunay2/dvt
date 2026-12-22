// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { CanvasModelOutputSample } from './CanvasModelOutputSample';
import { CanvasOperationPreviewContext } from './canvasOperationSample';
import type { CanvasRelationalTreeNode } from './canvasRelationalTreeProjection';

const read: CanvasRelationalTreeNode = {
  relationId: 'read-1',
  locator: 'read-1',
  operator: 'read',
  substraitKind: 'read',
  displayName: 'Orders',
  sourceRef: null,
  output: { fields: [] },
  expressionRefs: [],
  decorations: [],
  children: [],
};

describe('inspecting the model result', () => {
  let host: HTMLDivElement;
  let root: Root;
  const execute = vi.fn();
  const onExecuteSource = vi.fn();
  function render(unapplied = false): void {
    const value = {
      execute,
      onExecuteSource,
      unapplied,
      available: !unapplied,
      current: null,
      nodeId: 'model',
      canvasId: 'flow',
      semanticDigest: 'a'.repeat(64),
      canEditModel: false,
      query: { previewTransformRows: vi.fn() },
      outputPlanRelationIds: new Set(['read-1']),
    };
    act(() =>
      root.render(
        <CanvasOperationPreviewContext.Provider value={value}>
          <CanvasModelOutputSample root={read} modelName="Orders" />
        </CanvasOperationPreviewContext.Provider>
      )
    );
  }
  beforeEach(() => {
    (
      globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true;
    useApplicationLanguageStore.setState({ language: 'es' });
    host = document.createElement('div');
    root = createRoot(host);
    execute.mockClear();
  });
  afterEach(() => {
    act(() => root.unmount());
    useApplicationLanguageStore.setState({ language: 'en' });
  });
  it('requests the terminal Read as a model without depending on the drawer', () => {
    render();
    const button = host.querySelector('button')!;
    expect(button.textContent).toContain('Ver muestra');
    act(() => button.click());
    expect(execute).toHaveBeenCalledWith('read-1', 'inspector');
    expect(onExecuteSource).not.toHaveBeenCalled();
  });
  it('explains unapplied changes without offering a stale result', () => {
    render(true);
    expect(host.querySelector('button')?.disabled).toBe(true);
    expect(host.textContent).toContain('configurada y guardada');
    expect(execute).not.toHaveBeenCalled();
  });
});
