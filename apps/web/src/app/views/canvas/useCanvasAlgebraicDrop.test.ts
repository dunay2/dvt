// @vitest-environment jsdom

import { act, createElement, type ReactElement } from 'react';
import type { Node } from '@xyflow/react';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { withTestQueryClient } from '../../../testing/reactQueryHarness';

import { resolveCanvasAlgebraicDropHover, useCanvasAlgebraicDrop } from './useCanvasAlgebraicDrop';
import {
  CANVAS_ALGEBRAIC_DROP_GAP,
  CANVAS_ALGEBRAIC_DROP_INSET,
  CANVAS_ALGEBRAIC_DROP_PADDING,
  resolveCanvasAlgebraicDropGrid,
  resolveCanvasAlgebraicDropIndex,
} from './canvasAlgebraicDropGeometry';

function node(
  id: string,
  x: number,
  operations: readonly (
    | 'inner_join'
    | 'left_join'
    | 'left_semi_join'
    | 'left_anti_join'
    | 'right_semi_join'
    | 'right_anti_join'
    | 'union_all'
  )[]
): Node {
  return {
    id,
    position: { x, y: 0 },
    measured: { width: 100, height: 100 },
    data: {
      resolveAlgebraicCompositionOperations: vi.fn(() => [...operations]),
    },
  };
}

type DropHarness = Readonly<{
  api: () => ReturnType<typeof useCanvasAlgebraicDrop>;
  compose: ReturnType<typeof vi.fn>;
  source: Node;
  target: Node;
  moved: Node;
  update: (cards?: Node[], enabled?: boolean, id?: string) => Promise<void>;
  drag: (card?: Node) => void;
  stop: (card?: Node, cards?: Node[]) => void;
}>;

async function mountDrop(): Promise<DropHarness> {
  const source = node('source', 0, []);
  const compose = vi.fn();
  const target = node('transform', 200, ['inner_join', 'union_all']);
  target.data.onComposeCanvasNodes = compose;
  const nodes = [source, target];
  const moved = { ...source, position: { x: 180, y: 0 } };
  let api!: ReturnType<typeof useCanvasAlgebraicDrop>;
  function Probe(props: Readonly<{ cards: Node[]; enabled: boolean; id: string }>): null {
    api = useCanvasAlgebraicDrop(props.cards, props.enabled, props.id);
    return null;
  }

  const render = (cards = nodes, enabled = true, id = 'original'): ReactElement =>
    createElement(Probe, { cards, enabled, id });
  const host = await withTestQueryClient(render());
  onTestFinished(host.cleanup);
  return {
    api: () => api,
    compose,
    source,
    target,
    moved,
    update: (...args: Parameters<typeof render>) => host.render(render(...args)),
    drag: (card = moved) => act(() => api.handleNodeDrag(card, [card])),
    stop: (card = moved, cards = [card]) => act(() => api.handleNodeDragStop(card, cards)),
  };
}

describe('Canvas algebraic drop', () => {
  it('selects the admitted operation represented by the occupied half of the target', () => {
    const target = node('transform', 100, ['inner_join', 'union_all']);

    expect(resolveCanvasAlgebraicDropHover(node('source', 80, []), [target])).toMatchObject({
      targetNodeId: target.id,
      activeOperation: 'inner_join',
    });
    expect(resolveCanvasAlgebraicDropHover(node('source', 130, []), [target])).toMatchObject({
      targetNodeId: target.id,
      activeOperation: 'union_all',
    });
  });

  it('does not invent a drop target when no canonical operation is admitted', () => {
    expect(
      resolveCanvasAlgebraicDropHover(node('source', 100, []), [node('transform', 100, [])])
    ).toBeNull();
  });

  it('maps every admitted JOIN-family landing cell instead of blocking after two choices', () => {
    const operations = [
      'inner_join',
      'left_join',
      'left_semi_join',
      'left_anti_join',
      'right_semi_join',
      'right_anti_join',
    ] as const;
    const target = node('transform', 100, operations);
    const dragged = {
      ...node('source', 130, []),
      position: { x: 130, y: 33 },
    };

    expect(resolveCanvasAlgebraicDropHover(dragged, [target])).toMatchObject({
      targetNodeId: target.id,
      activeOperation: 'right_anti_join',
    });
  });

  it('hit-tests every rendered cell from the same compact grid geometry', () => {
    const operationCount = 10;
    const width = 240;
    const height = 180;
    const { columns, rows } = resolveCanvasAlgebraicDropGrid(operationCount);
    const offset = CANVAS_ALGEBRAIC_DROP_INSET + CANVAS_ALGEBRAIC_DROP_PADDING;
    const cellWidth = (width - offset * 2 - CANVAS_ALGEBRAIC_DROP_GAP * (columns - 1)) / columns;
    const cellHeight = (height - offset * 2 - CANVAS_ALGEBRAIC_DROP_GAP * (rows - 1)) / rows;

    expect(
      Array.from({ length: operationCount }, (_, index) => {
        const column = index % columns;
        const row = Math.floor(index / columns);
        return resolveCanvasAlgebraicDropIndex({
          operationCount,
          width,
          height,
          x: offset + column * (cellWidth + CANVAS_ALGEBRAIC_DROP_GAP) + cellWidth / 2,
          y: offset + row * (cellHeight + CANVAS_ALGEBRAIC_DROP_GAP) + cellHeight / 2,
        });
      })
    ).toEqual(Array.from({ length: operationCount }, (_, index) => index));
  });

  it.each([
    [16, 16, 0],
    [48, 48, 0],
    [52, 16, 1],
    [16, 84, 2],
    [15, 20, null],
    [50, 20, null],
    [20, 50, null],
    [70, 70, null],
    [20, 85, null],
  ] as const)('hits the visible choice at %i, %i', (x, y, expected) => {
    expect(
      resolveCanvasAlgebraicDropIndex({ operationCount: 3, width: 100, height: 100, x, y })
    ).toBe(expected);
  });

  it('uses the last measured size and refuses a cell with no room', async () => {
    const h = await mountDrop();
    const right = { ...h.moved, position: { x: 230, y: 0 } };
    h.drag(right);
    const resized = { ...h.target, width: 100, measured: { width: 220, height: 100 } };
    await h.update([h.source, resized]);
    h.stop(right);
    expect(h.compose).not.toHaveBeenCalled();
    h.drag(right);
    expect(h.api().nodes[1]?.data.algebraicDrop).toMatchObject({ activeOperation: 'inner_join' });
    await h.update([h.source, { ...resized, measured: { width: 36, height: 100 } }]);
    h.stop(right);
    expect(h.compose).not.toHaveBeenCalled();
    expect(
      resolveCanvasAlgebraicDropIndex({ operationCount: 2, width: 36, height: 100, x: 16, y: 20 })
    ).toBeNull();
  });

  it('uses the current handler after a valid release and cancels a removed source', async () => {
    const h = await mountDrop();
    h.drag();
    const latest = vi.fn();
    const target = { ...h.target, data: { ...h.target.data, onComposeCanvasNodes: latest } };
    await h.update([h.source, target]);
    h.stop();
    expect(latest).toHaveBeenCalledOnce();
    expect(h.compose).not.toHaveBeenCalled();
    h.drag();
    await h.update([target]);
    h.stop();
    expect(latest).toHaveBeenCalledOnce();
  });

  it('retains the list and the target across repeated movements inside one cell', async () => {
    const h = await mountDrop();
    h.drag();
    const first = h.api().nodes;
    const published = new Set([first]);
    for (let step = 1; step <= 10; step++) {
      h.drag({ ...h.moved, position: { x: 180 + step, y: 0 } });
      published.add(h.api().nodes);
    }
    expect(published.size).toBe(1);
    expect(h.api().nodes[1]).toBe(first[1]);
    expect(first[0]).toBe(h.source);
    expect(first[1]?.data.algebraicDrop).toMatchObject({ activeOperation: 'inner_join' });
    const right = { ...h.moved, position: { x: 230, y: 0 } };
    h.drag(right);
    expect(h.api().nodes[1]?.data.algebraicDrop).toMatchObject({ activeOperation: 'union_all' });
    expect(h.api().nodes[0]).toBe(h.source);
    h.stop(right);
    h.stop(right);
    expect(h.compose).toHaveBeenCalledExactlyOnceWith({
      sourceNodeId: h.source.id,
      targetNodeId: h.target.id,
      operation: 'union_all',
    });
    expect(h.api().nodes[1]).toBe(h.target);
  });

  it('republishes changed choices even when the highlighted operation is the same', async () => {
    const h = await mountDrop();
    h.drag();
    const next = node(h.target.id, 200, ['inner_join', 'left_join']);
    await h.update([h.source, next]);
    h.drag();
    expect(h.api().nodes[1]?.data.algebraicDrop).toEqual({
      activeOperation: 'inner_join',
      operations: ['inner_join', 'left_join'],
    });
  });

  it('discards the previous gesture when the document or editing permission changes', async () => {
    const h = await mountDrop();
    h.drag();
    const prior = h.api();
    await h.update(undefined, true, 'sibling');
    act(() => prior.handleNodeDragStop(h.moved, [h.moved]));
    h.stop();
    h.drag();
    await h.update(undefined, false, 'sibling');
    expect(h.api().nodes[1]).toBe(h.target);
    await h.update(undefined, true, 'sibling');
    h.stop();
    expect(h.compose).not.toHaveBeenCalled();
  });

  it('blocks a stale offer after the target denies the operation or moves', async () => {
    const h = await mountDrop();
    h.drag();
    const changed = node(h.target.id, 200, ['union_all']);
    changed.data.onComposeCanvasNodes = h.compose;
    await h.update([h.source, changed]);
    h.stop();
    expect(h.compose).not.toHaveBeenCalled();
    h.drag();
    await h.update([h.source, { ...changed, position: { x: 400, y: 0 } }]);
    h.stop();
    expect(h.compose).not.toHaveBeenCalled();
  });

  it('ignores a hidden, removed or newly covered target', async () => {
    const h = await mountDrop();
    h.drag();
    await h.update([h.source, { ...h.target, hidden: true }]);
    h.stop();
    await h.update();
    h.drag();
    await h.update([h.source]);
    h.stop();
    await h.update();
    h.drag();
    await h.update([h.source, node('cover', 200, ['inner_join']), h.target]);
    h.stop();
    expect(h.compose).not.toHaveBeenCalled();
  });

  it('rejects a multi-card release or a different source from the one that hovered', async () => {
    const h = await mountDrop();
    h.drag();
    h.stop(h.moved, [h.moved, h.target]);
    h.drag();
    h.stop({ ...h.moved, id: 'other' });
    expect(h.compose).not.toHaveBeenCalled();
  });
});
