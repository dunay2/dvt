// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import {
  InspectorRelationshipHighlight,
  useHighlightedRelationship,
} from './InspectorRelationshipHighlight';
import { InspectorRelationshipFocusContext } from './inspectorRelationshipFocusContext';
import { NodePropertyTable } from './NodePropertyTable';

const edges = [
  { id: 'left', source: 'shared', target: 'model', ariaLabel: 'Sales → Orders' },
  { id: 'right', source: 'shared', target: 'other', ariaLabel: 'Sales → Returns' },
  { id: 'output', source: 'model', target: 'sink', ariaLabel: 'Orders → Target' },
];

function RelationProbe(): JSX.Element {
  const link = useHighlightedRelationship();
  return <output>{link?.id}</output>;
}

function inspect(model: string, documentId: string, visible = true): JSX.Element {
  return (
    <InspectorRelationshipHighlight documentKey={documentId} inspectedId={model} edges={edges}>
      <InspectorRelationshipFocusContext.Provider value={jump}>
        {visible && (
          <NodePropertyTable
            surface="workbench"
            section={{
              id: 'inputs-outputs',
              label: 'Lineage',
              rows: [],
              tableRows: [
                {
                  id: 'input:left',
                  cells: { nodeId: 'shared', node: 'Sales', direction: 'Input' },
                },
                {
                  id: 'output:output',
                  cells: { nodeId: 'sink', node: 'Target', direction: 'Output' },
                },
              ],
            }}
          />
        )}
        <RelationProbe />
      </InspectorRelationshipFocusContext.Provider>
    </InspectorRelationshipHighlight>
  );
}

let host: HTMLDivElement;
let root: Root;
const jump = vi.fn();

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  jump.mockClear();
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

function press(index: number, detail = 0): void {
  const button = host.querySelectorAll('button')[index]!;
  act(() => {
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, detail }));
  });
}

it('highlights only the inspected path by mouse and keyboard without navigation', () => {
  act(() => root.render(inspect('model', 'doc')));
  press(0, 1);
  expect(host.querySelector('output')?.textContent).toBe('left');
  expect(host.querySelector('button[aria-pressed=true]')?.textContent).toContain('Sales');
  expect(host.querySelector('[role=status]')?.textContent).toContain('Sales → Orders');
  press(1);
  expect(host.querySelector('output')?.textContent).toBe('output');
  expect(host.querySelectorAll('button[aria-pressed=true]')).toHaveLength(1);
  press(1);
  expect(host.querySelector('output')?.textContent).toBe('');
  expect(jump).not.toHaveBeenCalled();
});

it.each([
  ['document', inspect('model', 'different')],
  ['model', inspect('other', 'doc')],
  ['section', inspect('model', 'doc', false)],
] as const)('clears the path when switching %s even on returning', (_, other) => {
  act(() => root.render(inspect('model', 'doc')));
  press(0);
  expect(host.querySelector('output')?.textContent).toBe('left');
  act(() => root.render(other));
  expect(host.querySelector('output')?.textContent).toBe('');
  act(() => root.render(inspect('model', 'doc')));
  expect(host.querySelector('[aria-pressed=true]')).toBeNull();
  expect(host.querySelector('output')?.textContent).toBe('');
});
