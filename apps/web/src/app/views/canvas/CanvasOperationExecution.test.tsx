// @vitest-environment jsdom
/** Real card actions own data requests; the Properties frame never owns their lifecycle. */
import { asIsoUtcString } from '@dvt/contracts';
import { act, Fragment, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { TransformDataSampleResponseSchema } from '@dvt/contracts';
import { CanvasOperationPreviewProvider } from './CanvasOperationDataPreview';
import { CanvasRelationalTreeEditorFrame } from './CanvasRelationalTreeEditorFrame';
import { CanvasRelationalTreeLayout } from './CanvasRelationalTreeLayout';
import { RelationalLayoutSession } from './relational-layout/RelationalLayoutSession';
import type { CanvasRelationalTreeNode } from './canvasRelationalTreeProjection';
import { resolveCanvasViewCopy } from './canvasCopyCatalog';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';

it.each(
  (['en', 'es'] as const).flatMap((language) =>
    [false, true].flatMap((strict) =>
      (['join', 'read'] as const).map((operator) => ({ language, strict, operator }))
    )
  )
)(
  'executes the exact $operator card without replay after closing Properties or invalidation ($language, StrictMode: $strict)',
  async ({ language, strict, operator }) => {
    const previousLanguage = useApplicationLanguageStore.getState().language;
    useApplicationLanguageStore.setState({ language });
    const unappliedReason =
      language === 'es'
        ? 'Para ver los datos, la operación debe estar configurada y guardada.'
        : 'Preview requires a configured and saved operation.';
    const outsideReason = language === 'es' ? 'no forma parte del plan' : 'not part of the model';
    const Mode = strict ? StrictMode : Fragment;
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    const container = document.createElement('div');
    const dataHost = document.createElement('div');
    document.body.append(container, dataHost);
    const root = createRoot(container);
    const digest = 'a'.repeat(64);
    const relationId = `${operator}-1`;
    const onOpenData = vi.fn();
    const query = {
      previewTransformRows: vi.fn().mockResolvedValue(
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
            queriedAt: asIsoUtcString('2026-09-22T00:00:00.000Z'),
            limit: 20,
            navigation: 'bounded-first-page' as const,
          },
        })
      ),
    };
    const node: CanvasRelationalTreeNode = {
      locator: `rel:${relationId}`,
      relationId,
      operator,
      substraitKind: operator,
      operation: operator === 'join' ? 'inner_join' : 'read',
      displayName: 'a+b',
      sourceRef: null,
      output: { fields: [] },
      expressionRefs: [],
      decorations: [],
      children: [],
    };
    const render = (
      hidden = false,
      unapplied = false,
      semanticDigest = digest,
      included = true
    ): void => {
      act(() =>
        root.render(
          <Mode>
            <CanvasOperationPreviewProvider
              selection={{ node, modelName: 'Model', ordinal: 1, select: vi.fn() }}
              ports={{
                canvasId: 'canvas-test',
                query,
                dataHost,
                onOpenData,
                connectedModelRelationIds: operator === 'read' ? [relationId] : [],
              }}
              nodeId="model"
              semanticDigest={semanticDigest}
              outputPlanRelationIds={new Set(included ? [relationId] : [])}
              canEditModel={false}
              unapplied={unapplied}
            >
              <RelationalLayoutSession>
                <CanvasRelationalTreeLayout
                  root={node}
                  outputName="Model"
                  selectedLocator={node.locator}
                  copy={resolveCanvasViewCopy(language)}
                  onSelect={vi.fn()}
                />
              </RelationalLayoutSession>
              <CanvasRelationalTreeEditorFrame
                operation={node.operation!}
                relationId={node.relationId}
                hidden={hidden}
                onClose={() => undefined}
              >
                <input aria-label="Property" />
              </CanvasRelationalTreeEditorFrame>
            </CanvasOperationPreviewProvider>
          </Mode>
        )
      );
    };
    const execute = async (): Promise<void> => {
      await act(async () =>
        container.querySelector<HTMLButtonElement>('[data-slot="canvas-node-execute"]')!.click()
      );
    };
    try {
      render();
      expect(onOpenData).not.toHaveBeenCalled();
      expect(query.previewTransformRows).not.toHaveBeenCalled();
      expect(dataHost.querySelector('table')).toBeNull();
      expect(
        dataHost.querySelector('[data-slot="canvas-selected-operation-sample"]')
      ).not.toBeNull();
      await execute();
      expect(onOpenData).toHaveBeenCalledOnce();
      expect(query.previewTransformRows).toHaveBeenCalledExactlyOnceWith({
        canvasId: 'canvas-test',
        transformNodeId: 'model',
        relationId,
        semanticPlanSha256: digest,
        limit: 20,
      });
      const table = dataHost.querySelector('table');
      expect(table?.textContent).toContain('intermediate-result');
      if (operator === 'read') expect(dataHost.textContent).toContain(node.displayName);
      expect(container.querySelector('[data-slot="canvas-operation-data-preview"]')).toBeNull();
      render(true);
      expect(dataHost.querySelector('table')).toBe(table);
      render(true, true);
      expect(dataHost.querySelector('table')).toBeNull();
      expect(
        dataHost.querySelector('[data-slot="canvas-selected-operation-sample"]')
      ).not.toBeNull();
      expect(
        container.querySelector<HTMLButtonElement>('[data-slot="canvas-node-execute"]')!.title
      ).toBe(unappliedReason);
      await execute();
      expect(query.previewTransformRows).toHaveBeenCalledOnce();
      render(true, true, digest, false);
      const dirtyPreview = container.querySelector<HTMLButtonElement>(
        '[data-slot="canvas-node-execute"]'
      )!;
      expect(dirtyPreview.disabled).toBe(true);
      expect(dirtyPreview.title).toBe(unappliedReason);
      expect(
        container.querySelector('[data-slot="canvas-operation-preview-reason"]')?.textContent
      ).toBe(unappliedReason);
      await execute();
      expect(query.previewTransformRows).toHaveBeenCalledOnce();
      expect(onOpenData).toHaveBeenCalledOnce();
      render(true);
      expect(dataHost.querySelector('table')).toBeNull();
      expect(
        dataHost.querySelector('[data-slot="canvas-selected-operation-sample"]')
      ).not.toBeNull();
      expect(query.previewTransformRows).toHaveBeenCalledOnce();
      await execute();
      expect(query.previewTransformRows).toHaveBeenCalledTimes(2);
      render(true, false, 'b'.repeat(64));
      render(true);
      expect(query.previewTransformRows).toHaveBeenCalledTimes(2);
      expect(dataHost.querySelector('table')).toBeNull();
      expect(
        dataHost.querySelector('[data-slot="canvas-selected-operation-sample"]')
      ).not.toBeNull();
      render(true, false, digest, false);
      const preview = container.querySelector<HTMLButtonElement>(
        '[data-slot="canvas-node-execute"]'
      )!;
      expect(preview.disabled).toBe(true);
      expect(preview.title).toContain(outsideReason);
      expect(
        container.querySelector('[data-slot="canvas-operation-preview-reason"]')?.textContent
      ).toContain(outsideReason);
      await execute();
      expect(query.previewTransformRows).toHaveBeenCalledTimes(2);
      render(true);
      expect(
        container.querySelector<HTMLButtonElement>('[data-slot="canvas-node-execute"]')!.disabled
      ).toBe(false);
      expect(container.querySelector('[data-slot="canvas-operation-preview-reason"]')).toBeNull();
    } finally {
      act(() => root.unmount());
      container.remove();
      dataHost.remove();
      vi.unstubAllGlobals();
      useApplicationLanguageStore.setState({ language: previousLanguage });
    }
  }
);
