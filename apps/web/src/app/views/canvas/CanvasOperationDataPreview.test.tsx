// @vitest-environment jsdom
import { asIsoUtcString } from '@dvt/contracts';
import { act, useContext } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  TransformDataSampleResponseSchema,
  type TransformDataSampleResponse,
} from '@dvt/contracts';
import { CanvasModelOutputSample } from './CanvasModelOutputSample';
import { CanvasOperationPreviewProvider } from './CanvasOperationDataPreview';
import { CanvasOperationPreviewContext, type OperationSelection } from './canvasOperationSample';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { CanvasTransformDataSampleOutsideOutputPlanError } from '../../ports/canvasDataSample';

import type { CanvasRelationalTreeNode } from './canvasRelationalTreeProjection';

function selection(relationId: string): OperationSelection {
  const node: CanvasRelationalTreeNode = {
    locator: 'rel:' + relationId,
    relationId,
    operator: 'join',
    substraitKind: 'join',
    operation: 'inner_join',
    displayName: 'Join',
    sourceRef: null,
    output: { fields: [] },
    expressionRefs: [],
    decorations: [],
    children: [],
  };
  return { node, modelName: 'Orders', ordinal: relationId === 'join-1' ? 1 : 6, select: vi.fn() };
}

function Execute({ relationId }: Readonly<{ relationId: string }>): JSX.Element {
  const context = useContext(CanvasOperationPreviewContext);
  return (
    <button
      data-slot="test-execute"
      disabled={context?.unapplied}
      onClick={() => context?.execute(relationId)}
    >
      Execute
    </button>
  );
}

describe('selected operation data preview', () => {
  let container: HTMLDivElement;
  let controls: HTMLDivElement;
  let root: Root;
  const digest = 'a'.repeat(64);
  const openData = vi.fn();
  const query = { previewTransformRows: vi.fn() };
  const sample = (relationId: string): TransformDataSampleResponse =>
    TransformDataSampleResponseSchema.parse({
      contractVersion: 1,
      canvasId: 'canvas-test',
      transformNodeId: 'model',
      relationId,
      semanticPlanSha256: digest,
      draftRevision: 'r7',
      columns: [{ name: 'id', type: 'integer', nullable: false }],
      rows: [{ values: ['intermediate-result'] }],
      limit: 20,
      truncated: false,
      provenance: {
        mode: 'live' as const,
        sourceRefs: [
          {
            schemaVersion: 'connected-source-ref.v1' as const,
            connectionRef: {
              schemaVersion: 'connection-ref.v1' as const,
              connectionId: 'local-postgres-proof',
              provider: 'postgres',
            },
            sourceObjectId: 'relation/dvt/public/orders',
          },
        ],
        queriedAt: asIsoUtcString('2026-09-19T00:00:00.000Z'),
        limit: 20,
        navigation: 'bounded-first-page' as const,
      },
    });
  beforeEach(() => {
    (
      globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    controls = document.createElement('div');
    document.body.append(container, controls);
    root = createRoot(controls);
    openData.mockClear();
    query.previewTransformRows.mockReset();
    useApplicationLanguageStore.setState({ language: 'en' });
  });
  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    controls.remove();
    useApplicationLanguageStore.setState({ language: 'en' });
  });
  function render(
    relationId: string,
    unapplied = false,
    inputRevision = '',
    unavailableRelationIds?: ReadonlySet<string>,
    outputPlanRelationIds: ReadonlySet<string> = new Set(['join-1', 'join-2'])
  ): void {
    act(() =>
      root.render(
        <CanvasOperationPreviewProvider
          selection={selection(relationId)}
          ports={{
            canvasId: 'canvas-test',
            query,
            dataHost: container,
            onOpenData: openData,
            inputRevision,
            unavailableRelationIds,
          }}
          nodeId="model"
          semanticDigest={digest}
          outputPlanRelationIds={outputPlanRelationIds}
          canEditModel={false}
          unapplied={unapplied}
        >
          <Execute relationId={relationId} />
          <CanvasModelOutputSample root={selection(relationId).node!} modelName="Orders" />
        </CanvasOperationPreviewProvider>
      )
    );
  }
  async function preview(): Promise<void> {
    await act(async () => {
      controls.querySelector<HTMLButtonElement>('[data-slot="test-execute"]')!.click();
    });
  }
  it('shares one sample in the inspector and drawer without opening or reloading the drawer', async () => {
    query.previewTransformRows.mockResolvedValue(sample('join-1'));
    render('join-1');
    const toggle = (): HTMLButtonElement =>
      controls.querySelector<HTMLButtonElement>('[data-slot="model-values-toggle"]')!;
    expect(query.previewTransformRows).not.toHaveBeenCalled();
    await act(async () => toggle().click());
    expect(openData).not.toHaveBeenCalled();
    expect(query.previewTransformRows).toHaveBeenCalledOnce();
    expect(controls.querySelector('table')?.textContent).toContain('intermediate-result');
    expect(container.querySelector('table')?.textContent).toContain('intermediate-result');
    await act(async () => toggle().click());
    expect(controls.querySelector('table')).toBeNull();
    await act(async () => toggle().click());
    expect(query.previewTransformRows).toHaveBeenCalledOnce();
    await act(async () =>
      controls.querySelector<HTMLButtonElement>('[data-slot="canvas-model-preview"]')!.click()
    );
    expect(query.previewTransformRows).toHaveBeenCalledTimes(2);
    expect(openData).not.toHaveBeenCalled();
    render('join-2');
    expect(controls.querySelector('table')).toBeNull();
    expect(container.querySelector('table')).toBeNull();
  });
  it('rejects a detached operation even when a caller invokes the context directly', async () => {
    render('detached', false);
    await preview();
    expect(query.previewTransformRows).not.toHaveBeenCalled();
    expect(container.querySelector('table')).toBeNull();
    expect(
      container.querySelector<HTMLButtonElement>('[data-slot="canvas-selected-operation-sample"]')
        ?.disabled
    ).toBe(true);
  });
  it.each([
    ['en', 'This operation is not part of the model’s output plan.'],
    ['es', 'Esta operación no forma parte del plan de salida del modelo.'],
  ] as const)('localizes a server-side outside-plan rejection (%s)', async (language, message) => {
    useApplicationLanguageStore.setState({ language });
    query.previewTransformRows.mockRejectedValue(
      new CanvasTransformDataSampleOutsideOutputPlanError()
    );
    render('join-1');
    await preview();
    expect(container.querySelector('[role="alert"]')?.textContent).toContain(message);
    expect(container.textContent).not.toContain('PostgreSQL');
    expect(container.querySelector('table')).toBeNull();
  });
  it('clears old rows when admitted inputs change without changing the plan hash', async () => {
    query.previewTransformRows.mockResolvedValue(sample('join-1'));
    render('join-1', false, 'both');
    await preview();
    expect(container.textContent).toContain('intermediate-result');
    render('join-1', false, 'country-only', new Set(['join-1']));
    expect(container.textContent).not.toContain('intermediate-result');
    await preview();
    expect(query.previewTransformRows).toHaveBeenCalledOnce();
  });
  it('rejects an in-flight sample after a publication change', async () => {
    let resolve!: (result: TransformDataSampleResponse) => void;
    query.previewTransformRows.mockReturnValue(
      new Promise((done) => {
        resolve = done;
      })
    );
    render('join-1', false, 'both');
    await preview();
    render('join-1', false, 'country-only');
    await act(async () => resolve(sample('join-1')));
    expect(container.textContent).not.toContain('intermediate-result');
  });
  it('invalidates a removed relation without blocking another admitted operation at the same digest', async () => {
    let resolve!: (result: TransformDataSampleResponse) => void;
    query.previewTransformRows.mockReturnValueOnce(
      new Promise((done) => {
        resolve = done;
      })
    );
    render('join-1');
    await preview();
    render('join-2', false, '', undefined, new Set(['join-2']));
    expect(container.querySelector('table')).toBeNull();
    query.previewTransformRows.mockResolvedValue(sample('join-2'));
    await preview();
    await act(async () =>
      resolve({ ...sample('join-1'), rows: [{ values: ['removed-operation'] }] })
    );
    expect(query.previewTransformRows).toHaveBeenCalledTimes(2);
    expect(container.querySelector('aside')?.dataset.relationId).toBe('join-2');
    expect(container.querySelector('table')?.textContent).toContain('intermediate-result');
    expect(container.textContent).not.toContain('removed-operation');
  });
  it.each([
    {
      language: 'es' as const,
      count: 3,
      limit: 20,
      truncated: false,
      expected: '3 filas · 1 columna',
    },
    {
      language: 'es' as const,
      count: 0,
      limit: 20,
      truncated: false,
      expected: '0 filas · 1 columna',
    },
    {
      language: 'en' as const,
      count: 20,
      limit: 20,
      truncated: true,
      expected: '20 rows · 1 column · More rows available',
    },
    {
      language: 'en' as const,
      count: 1,
      limit: 10,
      truncated: false,
      expected: '1 row · 1 column',
    },
  ])(
    'uses the shared compact heading and toolbar for $expected',
    async ({ language, count, limit, truncated, expected }) => {
      useApplicationLanguageStore.setState({ language });
      query.previewTransformRows.mockResolvedValue({
        ...sample('join-1'),
        rows: Array.from({ length: count }, () => ({ values: ['result'] })),
        limit,
        provenance: { ...sample('join-1').provenance, limit },
        truncated,
      });
      render('join-1');
      expect(container.querySelector('h2')).toBeNull();
      expect(container.querySelector('[data-slot="canvas-operation-record-count"]')).toBeNull();
      await preview();
      const heading = container.querySelector('header');
      const title = language === 'es' ? 'Datos de INNER JOIN' : 'Data from INNER JOIN';
      expect(heading?.querySelector('h2')?.textContent).toBe(title + ' · #1 · Orders');
      const recordCount = container.querySelector('[data-slot="data-sample-summary"]')!;
      expect(recordCount.textContent).toBe(expected);
      const facts = container.querySelector('[data-slot="live-preview-facts"]')!;
      expect(recordCount.parentElement).toBe(heading);
      expect(facts.parentElement).toBe(heading);
      expect(
        container.querySelector(
          '[data-slot="data-grid-toolbar"] [data-slot="canvas-model-preview"]'
        )
      ).not.toBeNull();
      expect(container.querySelector('code')).toBeNull();
      expect(facts.textContent).toContain('LIVE');
      expect(container.querySelector('time')?.dateTime).toBe('2026-09-19T00:00:00.000Z');
      expect(container.querySelector('thead')?.textContent).toContain('id');
      const details = Array.from(facts.querySelectorAll('details')).find((item) =>
        item.textContent?.includes('r7')
      );
      expect(details).toBeTruthy();
      expect(details?.open).toBe(false);
      render('join-1');
      expect(container.querySelector('[data-slot="data-sample-summary"]')?.textContent).toBe(
        expected
      );
      expect(query.previewTransformRows).toHaveBeenCalledOnce();
    }
  );
  it('refreshes only the explicitly sampled selection, including identical card titles', async () => {
    query.previewTransformRows.mockResolvedValue(sample('join-1'));
    render('join-1');
    expect(query.previewTransformRows).not.toHaveBeenCalled();
    await preview();
    expect(query.previewTransformRows).toHaveBeenCalledWith({
      canvasId: 'canvas-test',
      transformNodeId: 'model',
      relationId: 'join-1',
      semanticPlanSha256: digest,
      limit: 20,
    });
    expect(container.querySelector('table')?.textContent).toContain('intermediate-result');
    render('join-2');
    expect(container.querySelector('table')).toBeNull();
    expect(container.querySelector('[data-slot="canvas-model-preview"]')).toBeNull();
    expect(query.previewTransformRows).toHaveBeenCalledOnce();
    expect(container.textContent).toContain('INNER JOIN · #6 · Orders');
    query.previewTransformRows.mockResolvedValue(sample('join-2'));
    await act(async () =>
      container
        .querySelector<HTMLButtonElement>('[data-slot="canvas-selected-operation-sample"]')!
        .click()
    );
    const refresh = container.querySelector<HTMLButtonElement>(
      '[data-slot="canvas-model-preview"]'
    )!;
    expect(refresh.getAttribute('aria-label')).toContain('INNER JOIN · #6 · Orders');
    await act(async () => refresh.click());
    expect(query.previewTransformRows.mock.calls.map(([request]) => request.relationId)).toEqual([
      'join-1',
      'join-2',
      'join-2',
    ]);
  });
  it('discards a delayed result even after switching back to the original relation', async () => {
    let complete!: (result: TransformDataSampleResponse) => void;
    query.previewTransformRows.mockReturnValueOnce(
      new Promise((done) => {
        complete = done;
      })
    );
    render('join-1');
    await preview();
    render('join-2');
    render('join-1');
    await act(async () => complete(sample('join-1')));
    expect(container.querySelector('table')).toBeNull();
    expect(container.textContent).toContain('INNER JOIN · #1 · Orders');
    expect(query.previewTransformRows).toHaveBeenCalledOnce();
  });
  it('ignores a response arriving after another operation is executed', async () => {
    let resolve!: (result: TransformDataSampleResponse) => void;
    query.previewTransformRows.mockReturnValueOnce(
      new Promise((done) => {
        resolve = done;
      })
    );
    render('join-1');
    await preview();
    render('join-2');
    query.previewTransformRows.mockResolvedValue(sample('join-2'));
    await preview();
    await act(async () => {
      resolve({ ...sample('join-1'), rows: [{ values: ['late-first-operation'] }] });
    });
    expect(container.querySelector('table')?.textContent).toContain('intermediate-result');
    expect(container.querySelector('table')?.textContent).not.toContain('late-first-operation');
    expect(container.querySelector('aside')?.dataset.relationId).toBe('join-2');
    expect(container.querySelector('[role="alert"]')).toBeNull();
  });
  it('blocks unapplied edits and rejects data tagged with another relation', async () => {
    render('join-1', true);
    expect(controls.querySelector<HTMLButtonElement>('[data-slot="test-execute"]')!.disabled).toBe(
      true
    );
    await preview();
    expect(query.previewTransformRows).not.toHaveBeenCalled();
    render('join-1');
    query.previewTransformRows.mockResolvedValue(sample('join-2'));
    await preview();
    expect(container.querySelector('table')).toBeNull();
    expect(container.querySelector('[role="alert"]')).not.toBeNull();
  });
});
