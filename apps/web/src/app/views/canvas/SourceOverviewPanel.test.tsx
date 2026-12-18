// @vitest-environment jsdom

import React, { act } from 'react';
import { fireEvent } from '@testing-library/dom';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { NodePropertiesReadModel } from '../../components/inspector/nodePropertiesContracts';
import type { CanonicalNode } from '../../types/canonical';
import type { CanvasInspectorNodeDraft } from './canvasInspectorAuthoring.types';
import { useCanvasNodeWorkbenchDraftController } from './useCanvasNodeWorkbenchDraftController';
import { SourceOverviewPanel } from './SourceOverviewPanel';

const node: CanonicalNode = {
  id: 'source-aut',
  name: 'aut',
  description: 'Authentication audit events captured from the local proof environment.',
  pluginId: 'dvt.warehouse-source',
  kind: 'dvt:source',
  role: 'input',
  status: 'idle',
  tags: ['source', 'dvt'],
  metadata: {
    connectedSourceRef: {
      schemaVersion: 'connected-source-ref.v1',
      connectionRef: {
        schemaVersion: 'connection-ref.v1',
        connectionId: 'local-postgres-proof',
        provider: 'postgres',
      },
      sourceObjectId: 'relation/dvt/auth_audit_events',
    },
    schema: 'dvt',
    tableName: 'auth_audit_events',
    comment: 'Generic node comment without external database authority.',
    sourceComment: 'Database table documentation.\n  Literal <script>text</script>.',
  },
};

const readModel: NodePropertiesReadModel = {
  nodeId: node.id,
  nodeName: node.name,
  sections: [
    {
      id: 'general',
      label: 'General',
      rows: [
        { id: 'schema', label: 'Schema', value: 'dvt' },
        { id: 'table', label: 'Table', value: 'auth_audit_events' },
      ],
      tableRows: [],
    },
    {
      id: 'columns',
      label: 'Columns',
      rows: [],
      tableRows: [
        { id: 'event_id', cells: { name: 'event_id', type: 'text' } },
        { id: 'created_at', cells: { name: 'created_at', type: 'timestamptz' } },
      ],
    },
    {
      id: 'comments',
      label: 'Comments',
      rows: [
        {
          id: 'comment',
          label: 'Comment',
          value: 'Generic node comment without external database authority.',
        },
      ],
      tableRows: [],
    },
  ],
};

function Harness({
  onApply,
  canEdit = true,
  source = node,
}: Readonly<{
  onApply: (draft: CanvasInspectorNodeDraft) => void;
  canEdit?: boolean;
  source?: CanonicalNode;
}>): JSX.Element {
  const draftController = useCanvasNodeWorkbenchDraftController(source);

  return (
    <SourceOverviewPanel
      node={source}
      nodes={[source]}
      edges={[]}
      readModel={readModel}
      authoring={{ canEditNode: canEdit, onApplyNodeDraft: onApply }}
      draftController={draftController}
    />
  );
}

describe('SourceOverviewPanel', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    (
      globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true;
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.clearAllMocks();
  });

  it('renders authoritative Source facts and DVT metadata without permanent form or save chrome', () => {
    act(() => root.render(<Harness onApply={vi.fn()} />));

    expect(container.textContent).toContain('Source metadata');
    expect(container.textContent).toContain('dvt');
    expect(container.textContent).toContain('auth_audit_events');
    expect(container.textContent).toContain('2');
    expect(container.textContent).toContain('DVT metadata');
    expect(container.querySelector('input')).toBeNull();
    expect(container.querySelector('textarea')).toBeNull();
    expect(container.textContent).not.toContain('Apply');
    expect(container.textContent).not.toContain('Save');
    expect(container.textContent).not.toContain('Autosaved');
  });

  it.each([
    ['table', 'Table'],
    ['view', 'View'],
    ['materialized-view', 'Materialized view'],
    [undefined, 'Unknown'],
    ['unsupported', 'Unknown'],
  ])('reports %s from persisted relation metadata', (relationType, label) => {
    const source = { ...node, metadata: { ...node.metadata, relationType } };
    act(() => root.render(<Harness source={source} onApply={vi.fn()} />));
    expect(container.querySelector('dt')?.textContent).toBe('Kind');
    expect(container.querySelector('dd')?.textContent).toBe(label);
  });

  it('does not relabel generic node comments as external database metadata', () => {
    act(() => root.render(<Harness onApply={vi.fn()} />));

    expect(container.querySelector('[data-slot="source-table-comment"]')?.textContent).toContain(
      'Database table documentation.\n  Literal <script>text</script>.'
    );
    expect(container.querySelector('script')).toBeNull();
    expect(container.textContent).not.toContain(
      'Generic node comment without external database authority.'
    );
  });

  it('uses the existing authoring command rail when activated Name editing loses focus', async () => {
    const onApply = vi.fn();
    act(() => root.render(<Harness onApply={onApply} />));

    const nameBlock = container.querySelector('[data-slot="source-dvt-name"]');
    const editButton = Array.from(nameBlock?.querySelectorAll('button') ?? []).find(
      (button) => button.textContent === 'Edit'
    );
    expect(editButton).toBeDefined();

    await act(() => fireEvent.click(editButton!));
    const input = container.querySelector('input[aria-label="Name"]') as HTMLInputElement | null;
    expect(input).not.toBeNull();

    await act(() => fireEvent.input(input!, { target: { value: 'audit events' } }));
    await act(() => fireEvent.focusOut(input!));

    expect(onApply).toHaveBeenCalledTimes(1);
    expect(onApply.mock.calls[0]?.[0]).toMatchObject({ name: 'audit events' });
  });

  // A shared field must not introduce an action where authoring admission denied it.
  it('keeps read-only metadata passive', () => {
    const onApply = vi.fn();
    act(() => root.render(<Harness onApply={onApply} canEdit={false} />));
    expect(container.querySelector('button, input, textarea')).toBeNull();
    expect(container.textContent).toContain('Authentication audit events');
    expect(onApply).not.toHaveBeenCalled();
  });

  // Moving the action and input into a shared template must not turn Escape blur into save.
  it('cancels an activated field without committing its blur', async () => {
    const onApply = vi.fn();
    act(() => root.render(<Harness onApply={onApply} />));
    const action = container.querySelector('[data-slot="source-dvt-name"] button');
    await act(() => fireEvent.click(action!));
    const input = container.querySelector('input[aria-label="Name"]')!;
    await act(() => fireEvent.input(input, { target: { value: 'discarded' } }));
    await act(() => fireEvent.keyDown(input, { key: 'Escape' }));
    expect(onApply).not.toHaveBeenCalled();
    expect(container.querySelector('input')).toBeNull();
    expect(container.querySelector('[data-slot="source-dvt-name"]')?.textContent).toContain('aut');
  });
});
