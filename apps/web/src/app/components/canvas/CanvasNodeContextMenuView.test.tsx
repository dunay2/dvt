import { fireEvent, screen } from '@testing-library/dom';
import type { ButtonHTMLAttributes, HTMLAttributes } from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CanvasNodeContextMenuView } from './CanvasNodeContextMenuView';
import type { CanvasNodeContextMenuModel } from './canvasNodeContextMenuModel';

vi.mock('@radix-ui/react-context-menu', () => ({
  Portal: ({ children }: HTMLAttributes<HTMLDivElement>) => children,
  Content: ({
    children,
    className,
    'data-slot': slot,
  }: HTMLAttributes<HTMLDivElement> & { 'data-slot'?: string }) => (
    <div role="menu" className={className} data-slot={slot}>
      {children}
    </div>
  ),
  Item: ({
    children,
    disabled,
    onSelect,
    title,
    ...props
  }: ButtonHTMLAttributes<HTMLButtonElement> & {
    onSelect?: () => void;
  }) => (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      title={title}
      onClick={onSelect}
      {...props}
    >
      {children}
    </button>
  ),
  Label: ({ children, ...props }: HTMLAttributes<HTMLDivElement>) => (
    <div {...props}>{children}</div>
  ),
  Separator: (props: HTMLAttributes<HTMLHRElement>) => <hr role="separator" {...props} />,
}));

const NODE_CONTEXT_MENU_MODEL: CanvasNodeContextMenuModel = {
  target: {
    kind: 'node',
    nodeId: 'model-orders',
    nodeName: 'Orders model',
  },
  actionGroups: [
    {
      id: 'edit',
      label: 'Edit',
      actions: [
        {
          id: 'open-properties',
          label: 'Properties',
          intent: 'query',
          disabled: false,
        },
        {
          id: 'duplicate-node',
          label: 'Duplicate',
          intent: 'command',
          disabled: false,
        },
        {
          id: 'select-node-for-execution',
          label: 'Select for execution',
          intent: 'command',
          disabled: false,
        },
      ],
    },
    {
      id: 'danger',
      label: 'Danger',
      actions: [
        {
          id: 'remove-node',
          label: 'Delete',
          intent: 'command',
          destructive: true,
          disabled: false,
        },
      ],
    },
  ],
};

describe('CanvasNodeContextMenuView', () => {
  let container: HTMLDivElement;
  let root: Root;
  let previousActEnvironment: boolean | undefined;

  beforeEach(() => {
    const globalObject = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean };
    previousActEnvironment = globalObject.IS_REACT_ACT_ENVIRONMENT;
    globalObject.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    const globalObject = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean };
    if (previousActEnvironment === undefined) {
      Reflect.deleteProperty(globalObject, 'IS_REACT_ACT_ENVIRONMENT');
    } else {
      globalObject.IS_REACT_ACT_ENVIRONMENT = previousActEnvironment;
    }
  });

  it('renders Properties through the backed inspector query', () => {
    const onAction = vi.fn();

    act(() => {
      root.render(
        <CanvasNodeContextMenuView model={NODE_CONTEXT_MENU_MODEL} onAction={onAction} />
      );
    });

    expect(screen.getByRole('menu').dataset.slot).toBe('canvas-node-context-menu');
    expect(screen.getByText('Orders model')).toBeTruthy();

    act(() => {
      fireEvent.click(screen.getByRole('menuitem', { name: 'Properties' }));
      fireEvent.click(screen.getByRole('menuitem', { name: 'Duplicate' }));
      fireEvent.click(screen.getByRole('menuitem', { name: 'Select for execution' }));
      fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));
    });

    expect(onAction).toHaveBeenNthCalledWith(1, 'open-properties');
    expect(onAction).toHaveBeenNthCalledWith(2, 'duplicate-node');
    expect(onAction).toHaveBeenNthCalledWith(3, 'select-node-for-execution');
    expect(onAction).toHaveBeenNthCalledWith(4, 'remove-node');
    const deleteAction = screen.getByRole('menuitem', { name: 'Delete' });
    expect(deleteAction.dataset.variant).toBe('destructive');
    expect(
      deleteAction.classList.contains(
        'data-[variant=destructive]:text-[color:var(--status-danger)]'
      )
    ).toBe(true);

    for (const retiredNavigationLabel of [
      'Open workbench',
      'Open code',
      'Inputs / Outputs',
      'Tests',
      'Edit SQL',
    ]) {
      expect(screen.queryByRole('menuitem', { name: retiredNavigationLabel })).toBeNull();
    }
  });
});
