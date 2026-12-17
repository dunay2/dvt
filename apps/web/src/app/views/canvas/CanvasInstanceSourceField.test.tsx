// @vitest-environment jsdom
/** Exercise the real source selector, instance command and semantic projection together. */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { fireEvent, within } from '@testing-library/dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { inspectPostgresInstanceSource } from '@dvt/postgres-projection';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { CanvasInstanceSourceField } from './CanvasInstanceSourceField';
import { applyCanvasInspectorNodeDraftToSession } from './canvasInspectorAuthoringCommand';
import { createCanvasInspectorNodeDraft } from './canvasInspectorAuthoringModel';
import { projectCanonicalNodeToAuthoringNode } from './canvasDraftAuthoring';
import { projectAuthoringNodeToCanonical } from '../../services/workspace/workspaceGraphDraftProjection';
import { changeCanvasInstanceSource } from './canvasInstanceSourceCommand';
import { createCanvasNodeInstance } from './canvasNodeInstance';
import { resolveCanvasDraftNodes } from './canvasDraftNodeCatalog';
import {
  outputFixture,
  sourceNode,
  projectedModel,
} from './canvasColumnOutputAuthoring.test-support';
import type { CanonicalNode } from '../../types/canonical';

const columns = [
  { name: 'id_tienda', type: 'integer', nullable: false },
  { name: 'importe', type: 'numeric(12,2)', nullable: false },
];
const initial = sourceNode('ventas_gc', columns);
const model = projectedModel(initial, ['id_tienda', 'importe']);
const tf = createCanvasNodeInstance(model, new Set(), 'tf');
const gc = createCanvasNodeInstance(model, new Set(), 'gc');
const source = sourceNode('ventas_tf', columns);
const legacy = sourceNode('ventas_legacy', [columns[0]!, { ...columns[1]!, name: 'total' }]);
const binding = { nodeId: source.id };

function sessionFixture(): {
  draftSession: ReturnType<typeof outputFixture>['draftSession'];
  catalog: Map<string, CanonicalNode>;
} {
  const nodes = [initial, model, tf, gc, source, legacy];
  const { draftSession } = outputFixture(initial, model);
  draftSession.workingSet.visibleNodeIds = nodes.map((n) => n.id);
  const catalog = new Map(nodes.map((n) => [n.id, n]));
  return { draftSession, catalog };
}

describe('Flow source binding', () => {
  let container: HTMLDivElement;
  let root: Root;
  const previous = useApplicationLanguageStore.getState().language;
  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    useApplicationLanguageStore.setState({ language: 'es' });
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
  });
  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    useApplicationLanguageStore.setState({ language: previous });
    vi.unstubAllGlobals();
  });

  function setup(canEditNode = true): {
    get: (id: string) => CanonicalNode;
    choose: (name: string, value: string) => void;
  } {
    const { catalog, draftSession } = sessionFixture();
    let session = draftSession;
    function select(
      nodeId: string,
      value: CanonicalNode['instanceSource']
    ): ReturnType<typeof changeCanvasInstanceSource> {
      const result = changeCanvasInstanceSource({ session, catalog, nodeId, binding: value });
      if (result.outcome === 'applied') session = result.draftSession;
      render();
      return result;
    }
    function render(): void {
      const nodes = resolveCanvasDraftNodes(session, catalog);
      root.render(
        <CanvasInstanceSourceField
          node={nodes.find((n) => n.id === tf.id)!}
          nodes={nodes}
          edges={[{ id: 'one', sourceId: initial.id, targetId: model.id, relation: 'lineage' }]}
          dirty={false}
          authoring={{ canEditNode, onSetInstanceSource: select, onApplyNodeDraft: vi.fn() }}
        />
      );
    }
    act(render);
    return {
      get: (id: string) => resolveCanvasDraftNodes(session, catalog).find((n) => n.id === id)!,
      choose: (name: string, value: string) =>
        act(() => {
          fireEvent.change(within(container).getByRole('combobox', { name }), {
            target: { value },
          });
        }),
    };
  }

  it('isolates a missing field, maps total, restores TF and keeps GC unchanged', () => {
    const { get, choose } = setup();
    const label = 'Fuente de esta instancia';
    choose(label, legacy.id);
    expect(within(container).getByRole('alert').textContent).toContain('importe');
    expect(get(tf.id).metadata).toBeUndefined();
    expect(get(gc.id).metadata).toEqual(model.metadata);
    choose('importe', 'total');
    expect(get(tf.id).metadata?.transformAuthoring).toBeDefined();
    expect(get(tf.id).instanceSource?.columns).toEqual({ importe: 'total' });
    choose(label, source.id);
    expect(get(tf.id).instanceSource).toEqual(binding);
    expect(get(tf.id).metadata).not.toEqual(model.metadata);
    choose(label, '');
    expect(get(tf.id).instanceSource).toBeUndefined();
    expect(get(tf.id).metadata).toEqual(model.metadata);
    expect(get(gc.id).metadata).toEqual(model.metadata);
  });
  it('disables the source control for a reader', () => {
    setup(false);
    expect(within(container).getByRole('combobox').matches(':disabled')).toBe(true);
  });
});

it('adopts compatible revisions and blocks a newly required field', () => {
  const { catalog, draftSession } = sessionFixture();
  const result = changeCanvasInstanceSource({
    session: draftSession,
    catalog,
    nodeId: tf.id,
    binding,
  });
  if (result.outcome !== 'applied') throw new Error('Binding was rejected');
  const current = result.draftSession;
  const revision = projectedModel(initial, ['importe']);
  const active = (): CanonicalNode =>
    resolveCanvasDraftNodes(current, catalog).find((n) => n.id === tf.id)!;
  const before = active().metadata;
  current.localNodeCatalog = { ...current.localNodeCatalog, [model.id]: revision };
  expect(active().metadata?.transformAuthoring).toBeDefined();
  expect(active().metadata).not.toEqual(before);
  const extra = sourceNode(initial.id, [
    ...columns,
    { name: 'fecha', type: 'date', nullable: false },
  ]);
  const incompatible = projectedModel(extra, ['importe', 'fecha']);
  current.localNodeCatalog = { ...current.localNodeCatalog, [model.id]: incompatible };
  expect(active().metadata).toBeUndefined();
  expect(inspectPostgresInstanceSource(incompatible, source, binding).fields).toContainEqual({
    name: 'fecha',
    physical: 'fecha',
    problem: 'missing',
  });
});

it.each([
  { type: 'integer', nullable: false },
  { type: 'numeric(12,2)', nullable: true },
])('requires compatible types and nullability for %o', (change) => {
  const altered = sourceNode(source.id, [columns[0]!, { ...columns[1]!, ...change }]);
  expect(inspectPostgresInstanceSource(model, altered, binding).problem).toBe('fields');
});

it('refuses another connection or a source outside the active Canvas', () => {
  const { catalog, draftSession: session } = sessionFixture();
  const input = { catalog, session, nodeId: tf.id, binding };
  const other = JSON.parse(
    JSON.stringify(source).replace('warehouse-main', 'another-connection')
  ) as CanonicalNode;
  catalog.set(source.id, other);
  expect(inspectPostgresInstanceSource(model, other, binding).problem).toBe('connection');
  expect(changeCanvasInstanceSource(input).outcome).toBe('rejected');
  catalog.set(source.id, source);
  session.workingSet.visibleNodeIds = session.workingSet.visibleNodeIds.filter(
    (id) => id !== source.id
  );
  expect(changeCanvasInstanceSource(input).outcome).toBe('rejected');
});

it('blocks two logical fields mapped to one physical column', () => {
  const review = inspectPostgresInstanceSource(model, source, {
    ...binding,
    columns: { importe: 'id_tienda' },
  });
  expect(review.fields.at(-1)?.problem).toBe('duplicate');
  expect(review.metadata).toBeUndefined();
});

const resultTarget = {
  schemaVersion: 'dvt-transform-result-target.v1',
  schema: 'qa',
  relation: 'normalizada_tf',
  connectionRef: {
    schemaVersion: 'connection-ref.v1',
    connectionId: 'warehouse-main',
    provider: 'postgres',
  },
} as const;

function withDestination({
  catalog,
  draftSession,
}: ReturnType<typeof sessionFixture>): typeof draftSession {
  const selected = changeCanvasInstanceSource({
    session: draftSession,
    catalog,
    nodeId: tf.id,
    binding,
  });
  if (selected.outcome !== 'applied') throw new Error('Expected source selection');
  return editDestination({ catalog, draftSession: selected.draftSession }, resultTarget.relation);
}

function editDestination(
  { catalog, draftSession }: ReturnType<typeof sessionFixture>,
  relation: string
): typeof draftSession {
  const draft = createCanvasInspectorNodeDraft(
    instance(resolveCanvasDraftNodes(draftSession, catalog))
  );
  if (draft.dvt?.kind !== 'transform') throw new Error('Expected transform');
  const applied = applyCanvasInspectorNodeDraftToSession({
    canonicalNodesById: catalog,
    draftSession,
    node: draftSession.localNodeCatalog![tf.id]!,
    workspaceScope: {
      tenantId: 'tenant',
      projectId: 'project',
      environmentId: 'dev',
      targetAdapter: 'temporal',
    },
    draft: {
      ...draft,
      dvt: { ...draft.dvt, materialized: 'table', resultTarget: { ...resultTarget, relation } },
    },
  });
  expect(applied.outcome).toBe('applied');
  if (applied.outcome !== 'applied') throw new Error('Expected local publication');
  return applied.draftSession;
}

function instance(nodes: CanonicalNode[]): CanonicalNode {
  return nodes.find((n) => n.id === tf.id)!;
}

it('retains the local destination after reopening and restoring the inherited source', () => {
  const fixture = sessionFixture();
  const { catalog, draftSession } = fixture;
  const next = resolveCanvasDraftNodes(withDestination(fixture), catalog);
  expect(next.find((n) => n.id === gc.id)?.metadata).toEqual(model.metadata);
  const saved = projectCanonicalNodeToAuthoringNode(instance(next));
  catalog.set(tf.id, projectAuthoringNodeToCanonical(saved));
  const config = { materialized: 'table', resultTarget };
  const reopened = instance(resolveCanvasDraftNodes(draftSession, catalog));
  expect(reopened.metadata?.config).toMatchObject(config);
  const restored = changeCanvasInstanceSource({
    session: draftSession,
    catalog,
    nodeId: tf.id,
    binding: undefined,
  });
  if (restored.outcome !== 'applied') throw new Error('Expected inherited source');
  const inherited = instance(resolveCanvasDraftNodes(restored.draftSession, catalog));
  expect(inherited.metadata?.config).toMatchObject(config);
  expect(inherited.metadata?.transformAuthoring).toEqual(model.metadata?.transformAuthoring);
});

it('accepts a new destination immediately after returning to the inherited source', () => {
  const fixture = sessionFixture();
  const { catalog } = fixture;
  const restored = changeCanvasInstanceSource({
    session: withDestination(fixture),
    catalog,
    nodeId: tf.id,
    binding: undefined,
  });
  if (restored.outcome !== 'applied') throw new Error('Expected inherited source');
  const next = editDestination({ catalog, draftSession: restored.draftSession }, 'restored_tf');
  const actual = instance(resolveCanvasDraftNodes(next, catalog));
  expect(actual.metadata?.config).toMatchObject({
    resultTarget: { ...resultTarget, relation: 'restored_tf' },
  });
  expect(actual.metadata?.transformAuthoring).toEqual(model.metadata?.transformAuthoring);
});

function changeIcon(
  { catalog, draftSession }: ReturnType<typeof sessionFixture>,
  modelIcon: 'model' | 'auto'
): typeof draftSession {
  const node = instance(resolveCanvasDraftNodes(draftSession, catalog));
  const result = applyCanvasInspectorNodeDraftToSession({
    canonicalNodesById: catalog,
    draftSession,
    node,
    workspaceScope: {
      tenantId: 'tenant',
      projectId: 'project',
      environmentId: 'dev',
      targetAdapter: 'temporal',
    },
    draft: { ...createCanvasInspectorNodeDraft(node), modelIcon },
  });
  if (result.outcome !== 'applied') throw new Error('Expected icon preference change');
  return result.draftSession;
}

it('shares only the icon when a bound instance has its own table and destination', () => {
  const fixture = sessionFixture();
  const { catalog } = fixture;
  const draftSession = changeIcon({ catalog, draftSession: withDestination(fixture) }, 'model');
  const next = resolveCanvasDraftNodes(draftSession, catalog);
  expect(instance(next).metadata?.modelIcon).toBe('model');
  for (const node of next.filter((n) => [model.id, gc.id, tf.id].includes(n.id))) {
    catalog.set(
      node.id,
      projectAuthoringNodeToCanonical(projectCanonicalNodeToAuthoringNode(node))
    );
  }
  const reopenedSession = { ...fixture.draftSession, localNodeCatalog: {} };
  const reopened = resolveCanvasDraftNodes(reopenedSession, catalog);
  expect(instance(reopened).metadata?.modelIcon).toBe('model');
  expect(reopened.find((n) => n.id === gc.id)?.metadata).toEqual({
    ...model.metadata,
    modelIcon: 'model',
  });
  const reset = resolveCanvasDraftNodes(
    changeIcon({ catalog, draftSession: reopenedSession }, 'auto'),
    catalog
  );
  expect(reset.find((n) => n.id === model.id)?.metadata).toEqual(model.metadata);
  expect(instance(reset).metadata?.modelIcon).toBeUndefined();
  expect(instance(reset).instanceSource).toEqual(binding);
  expect(instance(reset).metadata?.config).toMatchObject({ resultTarget });
});
