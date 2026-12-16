// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';

import { OperationalDrawerTabPanel } from './OperationalDrawerPanelPrimitives';
it('mounts on demand, preserves a retained editor and releases it when retention ends', () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const container = document.createElement('div');
  const root = createRoot(container);
  function show(active: boolean, retainOnHide: boolean): HTMLTextAreaElement | null {
    act(() =>
      root.render(
        <OperationalDrawerTabPanel active={active} retainOnHide={retainOnHide} tabId="sql">
          <textarea />
        </OperationalDrawerTabPanel>
      )
    );
    return container.querySelector('textarea');
  }
  try {
    expect(show(false, true)).toBeNull();
    const editor = show(true, true);
    expect(editor).not.toBeNull();
    expect(show(false, true)).toBe(editor);
    expect(show(true, true)).toBe(editor);
    expect(show(false, false)).toBeNull();
    expect(show(false, true)).toBeNull();
  } finally {
    act(() => root.unmount());
    vi.unstubAllGlobals();
  }
});
