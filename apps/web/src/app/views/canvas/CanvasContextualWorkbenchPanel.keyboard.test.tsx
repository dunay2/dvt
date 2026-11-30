// @vitest-environment jsdom
import { fireEvent, getByRole } from '@testing-library/dom';
import { act } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { CanvasContextualWorkbenchPanel } from './CanvasContextualWorkbenchPanel';
import { container, root, setupWorkbenchTest } from './CanvasRelationalTreeWorkbench.test-support';

describe('docked workbench keyboard navigation', () => {
  setupWorkbenchTest();

  it('lets the focused control consume Escape before closing the panel', async () => {
    const close = vi.fn();
    await act(async () =>
      root.render(
        <CanvasContextualWorkbenchPanel
          autoFocus
          title="Properties"
          closeLabel="Close"
          moveLabel="Move"
          onClose={close}
        >
          <input aria-label="Filter" />
        </CanvasContextualWorkbenchPanel>
      )
    );
    const filter = getByRole(container, 'textbox', { name: 'Filter' });
    await act(async () => filter.focus());
    filter.addEventListener('keydown', (event) => event.preventDefault(), { once: true });
    fireEvent.keyDown(filter, { key: 'Escape' });
    fireEvent.keyDown(filter, { key: 'Escape', repeat: true });
    expect(close).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(filter);

    fireEvent.keyDown(filter, { key: 'Escape' });
    expect(close).toHaveBeenCalledOnce();
  });
});
