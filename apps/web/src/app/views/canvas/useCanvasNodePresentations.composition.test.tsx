// @vitest-environment jsdom
import { act, createElement, type ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { withTestQueryClient } from '../../../testing/reactQueryHarness';
import { GraphNodeCardView } from '../../plugins/graph/GraphNodeCardView';
import { BASE_PROPS } from '../../plugins/graph/graphNodeCard.test-support';
import { buildGraphNodeCardReadModel } from '../../plugins/graph/graphNodeCardReadModel';
import { sharedSourceModelGraphNodeCardStrategy } from '../../plugins/graph/sharedSourceModelGraphNodeCardStrategy';
import { EDGE, SOURCE, buildCanonicalTransform } from './canvasOutputProjection.test-support';
import { selectModelDependencyOutputs } from './canvasModelOutputDependency.test-support';
import * as projection from './canvasNodePresentationProjection';
import { useCanvasNodePresentations } from './useCanvasNodePresentations';
import type { CanvasNodePresentationTruth } from '../../components/canvas/canvasNodePresentationTruth.contract';

afterEach(() => vi.restoreAllMocks());

type ModelUpdate = 'source' | 'repair' | 'document';
type ModelCard = {
  mounted: Awaited<ReturnType<typeof withTestQueryClient>>;
  notice(): Element | null;
  truth(): CanvasNodePresentationTruth;
  change(update: ModelUpdate): Promise<void>;
  resolve(): Promise<void>;
  reject(): Promise<void>;
};

async function mountModel(connected: boolean): Promise<ModelCard> {
  const manual = { ...SOURCE, metadata: { ...SOURCE.metadata, connectedSourceRef: undefined } };
  let source = connected ? SOURCE : manual;
  let model = buildCanonicalTransform();
  let values!: ReturnType<typeof useCanvasNodePresentations>;
  function Card(): ReactElement {
    values = useCanvasNodePresentations({ nodes: [source, model], edges: [EDGE] });
    const card = buildGraphNodeCardReadModel(model, { presentationTruth: values.get(model.id) }, [
      sharedSourceModelGraphNodeCardStrategy,
    ]);
    return createElement(GraphNodeCardView, { ...BASE_PROPS, cardModel: card });
  }
  const mounted = await withTestQueryClient(createElement(Card));
  const original = projection.projectCanvasGraphPresentation;
  let release!: () => void;
  let fail!: (error: Error) => void;
  const barrier = new Promise<void>((resolve, reject) => {
    release = resolve;
    fail = reject;
  });
  vi.spyOn(projection, 'projectCanvasGraphPresentation').mockImplementation(async (...args) => {
    await barrier;
    return original(...args);
  });
  return {
    mounted,
    notice: () => mounted.container.querySelector('[data-slot="graph-node-card-kind"]'),
    truth: () => values.get(model.id)!,
    async change(update) {
      if (update === 'source') source = { ...source, name: 'Renamed source' };
      if (update === 'repair' || update === 'document') source = SOURCE;
      if (update === 'document') {
        model = await selectModelDependencyOutputs(model, ['order_id'], { order_id: 'revised_id' });
      }
      await mounted.render(createElement(Card));
    },
    async resolve() {
      await act(async () => release());
    },
    async reject() {
      await act(async () => fail(new Error('Analysis failed')));
    },
  };
}

describe('a model card during input revalidation', () => {
  it.each(['source', 'repair', 'document'] as const)(
    'keeps the notice visible without publishing stale output on a %s change',
    async (update) => {
      const card = await mountModel(false);
      try {
        const notice = card.notice();
        expect(notice?.textContent).toBe('RECONNECT INPUT');
        await card.change(update);
        expect(card.notice()).toBe(notice);
        expect(notice?.textContent).toBe('Checking inputs');
        expect(card.truth().relationalComposition).toBeUndefined();
        expect(card.truth().code.kind).not.toBe('canonical');
        await card.resolve();
        expect(card.notice()?.textContent).toBe(
          update === 'source' ? 'RECONNECT INPUT' : undefined
        );
        if (update === 'repair') expect(card.truth().columns.state).toBe('ready');
        if (update === 'document')
          expect(card.truth().columns.declared.map((field) => field.name)).toEqual(['revised_id']);
      } finally {
        await card.mounted.cleanup();
      }
    }
  );

  it('clears the checking notice on failure and leaves output unavailable', async () => {
    const card = await mountModel(false);
    try {
      await card.change('source');
      expect(card.notice()?.textContent).toBe('Checking inputs');
      await card.reject();
      expect(card.notice()).toBeNull();
      expect(card.truth().columns).toMatchObject({
        state: 'unavailable',
        diagnostic: 'Analysis failed',
      });
      expect(card.truth().code.kind).not.toBe('canonical');
    } finally {
      await card.mounted.cleanup();
    }
  });

  it('never adds a reconnect or checking notice to a healthy card', async () => {
    const card = await mountModel(true);
    try {
      expect(card.notice()).toBeNull();
      await card.change('source');
      expect(card.notice()).toBeNull();
      await card.resolve();
      expect(card.notice()).toBeNull();
    } finally {
      await card.mounted.cleanup();
    }
  });
});
