import { describe, expect, it } from 'vitest';

import type { CanvasRelationalTreeNode } from './canvasRelationalTreeProjection';
import {
  CANVAS_RELATIONAL_OUTPUT_POSITION_ID,
  layoutCanvasRelationalTree,
} from './canvasRelationalTreeGeometry';
import { placeCanvasCardInViewport } from './canvasRelationalUnplacedCards';

function relation(
  locator: string,
  children: CanvasRelationalTreeNode['children'] = []
): CanvasRelationalTreeNode {
  return {
    locator,
    operator: children.length === 0 ? 'read' : 'join',
    substraitKind: children.length === 0 ? 'read' : 'join',
    relationId: locator,
    displayName: locator,
    sourceRef: null,
    output: { fields: [] },
    expressionRefs: [],
    decorations: [],
    children,
  };
}

describe('canvas relational-tree graph geometry', () => {
  it('keeps the start of an oversized operation inside the visible frame', () => {
    const frame = { x: 120, y: 80, width: 90, height: 240 };
    expect(placeCanvasCardInViewport(frame, { width: 224, height: 76 }, [])).toEqual({
      x: 120,
      y: 162,
    });
  });

  it('retains expanded world coordinates when corresponding operation identities and locators change', () => {
    const oldRoot = relation('old-project', [
      { role: 'input', ordinal: 0, node: relation('orders') },
    ]);
    const nextRoot = relation('new-project', oldRoot.children);
    const positions = new Map([
      ['orders', { x: -400, y: 100 }],
      ['old-project', { x: 0, y: 100 }],
      [CANVAS_RELATIONAL_OUTPUT_POSITION_ID, { x: 400, y: 100 }],
    ]);
    const sizes = new Map([
      ['orders', { width: 300, height: 240 }],
      ['old-project', { width: 300, height: 280 }],
    ]);
    const before = layoutCanvasRelationalTree(oldRoot, sizes, positions);
    const nextPositions = new Map(positions);
    nextPositions.delete('old-project');
    nextPositions.set('new-project', positions.get('old-project')!);
    const nextSizes = new Map(sizes);
    nextSizes.delete('old-project');
    nextSizes.set('new-project', sizes.get('old-project')!);
    const next = layoutCanvasRelationalTree(
      nextRoot,
      nextSizes,
      nextPositions,
      [],
      before.expansionFrame
    );
    expect(next.nodes.map(({ x, y }) => ({ x, y }))).toEqual(
      before.nodes.map(({ x, y }) => ({ x, y }))
    );
    expect(next.output).toMatchObject({ x: before.output!.x, y: before.output!.y });
  });
  it('places a new operation around fixed input and Output rectangles without moving either anchor', () => {
    const root = relation('new-operation', [
      { role: 'input', ordinal: 0, node: relation('orders') },
    ]);
    const positions = new Map([
      ['orders', { x: 36, y: 36 }],
      [CANVAS_RELATIONAL_OUTPUT_POSITION_ID, { x: 332, y: 36 }],
    ]);
    const layout = layoutCanvasRelationalTree(root, new Map(), positions);
    expect(layout.nodes.find((card) => card.node.relationId === 'orders')).toMatchObject(
      positions.get('orders')!
    );
    expect(layout.output).toMatchObject(positions.get(CANVAS_RELATIONAL_OUTPUT_POSITION_ID)!);
    const operation = layout.nodes[0]!;
    const output = layout.output!;
    expect(operation.x + operation.width).toBeLessThan(output.x);
    expect(operation.y).toBeGreaterThan(layout.nodes[1]!.y + layout.nodes[1]!.height);
  });

  it('keeps new stages before an anchored Output when the generated tree grows', () => {
    const root = relation('transform', [
      {
        role: 'input',
        ordinal: 0,
        node: relation('filter', [{ role: 'input', ordinal: 0, node: relation('orders') }]),
      },
    ]);
    const orders = { x: 36, y: 36 };
    const output = { x: 620, y: 36 };
    const positions = new Map([
      ['orders', orders],
      [CANVAS_RELATIONAL_OUTPUT_POSITION_ID, output],
    ]);
    const layout = layoutCanvasRelationalTree(root, new Map(), positions);
    const [transform, filter, input] = layout.nodes;
    expect(input).toMatchObject(orders);
    expect(layout.output).toMatchObject(output);
    expect(transform!.x + transform!.width).toBeLessThan(output.x);
    expect(filter!.x + filter!.width).toBeLessThan(transform!.x);
    expect(filter!.y).toBeGreaterThan(input!.y + input!.height);
    expect(layout).toEqual(layoutCanvasRelationalTree(root, new Map(), positions));
  });
  it('measures signed bounds without moving authored cards or Output', () => {
    const positions = new Map([
      ['orders', { x: -400, y: -200 }],
      [CANVAS_RELATIONAL_OUTPUT_POSITION_ID, { x: -80, y: -100 }],
    ]);
    const before = [...positions];
    const layout = layoutCanvasRelationalTree(relation('orders'), new Map(), positions);
    expect(layout.origin.x).toBeLessThan(-400);
    expect(layout.origin.y).toBeLessThan(-200);
    for (const card of [...layout.nodes, layout.output!]) {
      expect(card.x).toBeGreaterThanOrEqual(layout.origin.x);
      expect(card.y).toBeGreaterThanOrEqual(layout.origin.y);
      expect(card.x + card.width).toBeLessThanOrEqual(layout.origin.x + layout.width);
      expect(card.y + card.height).toBeLessThanOrEqual(layout.origin.y + layout.height);
    }
    expect([...positions]).toEqual(before);
  });

  it('keeps detail expansion invertible while crossing the origin', () => {
    const root = relation('join', [
      { role: 'left', ordinal: 0, node: relation('orders') },
      { role: 'right', ordinal: 1, node: relation('clients') },
    ]);
    const sizes = new Map([['orders', { width: 420, height: 240 }]]);
    const compact = layoutCanvasRelationalTree(root);
    const initial = new Map(
      compact.nodes.map((node) => [node.node.locator, { x: node.x, y: node.y }])
    );
    initial.set(CANVAS_RELATIONAL_OUTPUT_POSITION_ID, {
      x: compact.output!.x,
      y: compact.output!.y,
    });
    const expanded = layoutCanvasRelationalTree(root, sizes, initial);
    const before = compact.nodes.find((node) => node.node.locator === 'join')!;
    const displayed = expanded.nodes.find((node) => node.node.locator === 'join')!;
    const position = { x: -500, y: -200 };
    const positions = new Map(initial).set('join', position);
    const moved = layoutCanvasRelationalTree(root, sizes, positions, [], expanded.expansionFrame);
    expect(moved.nodes.find((node) => node.node.locator === 'join')).toMatchObject({
      x: displayed.x + position.x - before.x,
      y: displayed.y + position.y - before.y,
    });
    for (const card of expanded.nodes.filter((node) => node.node.locator !== 'join')) {
      expect(moved.nodes.find((node) => node.node.locator === card.node.locator)).toMatchObject({
        x: card.x,
        y: card.y,
      });
    }
    expect(
      layoutCanvasRelationalTree(root, new Map(), positions).nodes.find(
        (node) => node.node.locator === 'join'
      )
    ).toMatchObject(position);
  });

  it('reserves zoom detail around restored positions, terminal and detached cards without rewriting them', () => {
    const root = relation('join', [
      { role: 'left', ordinal: 0, node: relation('orders') },
      { role: 'right', ordinal: 1, node: relation('clients') },
    ]);
    const detached = [relation('pending')];
    const positions = new Map([
      ['orders', { x: 40, y: 0 }],
      ['clients', { x: 40, y: 150 }],
      ['join', { x: 400, y: 100 }],
      ['pending', { x: 400, y: 250 }],
      [CANVAS_RELATIONAL_OUTPUT_POSITION_ID, { x: 690, y: 100 }],
    ]);
    const before = [...positions];
    const sizes = new Map([
      ['join', { width: 420, height: 400 }],
      ['orders', { width: 420, height: 250 }],
      ['clients', { width: 420, height: 160 }],
    ]);
    const compact = layoutCanvasRelationalTree(root, new Map(), positions, detached);
    const expanded = layoutCanvasRelationalTree(root, sizes, positions, detached);
    const bounds = [...expanded.nodes, expanded.output!];
    for (const [index, card] of bounds.entries()) {
      for (const other of bounds.slice(index + 1)) {
        expect(
          card.x < other.x + other.width &&
            card.x + card.width > other.x &&
            card.y < other.y + other.height &&
            card.y + card.height > other.y
        ).toBe(false);
      }
    }
    expect([...positions]).toEqual(before);
    expect(layoutCanvasRelationalTree(root, new Map(), positions, detached)).toEqual(compact);
    expect(layoutCanvasRelationalTree(root, sizes, positions, detached)).toEqual(expanded);
    const join = expanded.nodes.find((node) => node.node.locator === 'join')!;
    for (const edge of expanded.edges) {
      expect(edge.toX).toBe(join.x);
      const child = expanded.nodes.find((node) => node.role === edge.role)!;
      expect(edge.fromX).toBe(child.x + child.width);
      expect(edge.fromY).toBe(child.y + child.height / 2);
    }
  });
  it('places leaves before operations and the Transform output after the root', () => {
    const root = relation('join', [
      { role: 'left', ordinal: 0, node: relation('orders') },
      { role: 'right', ordinal: 1, node: relation('clients') },
    ]);

    const layout = layoutCanvasRelationalTree(root);
    const join = layout.nodes.find((node) => node.node.locator === 'join')!;
    const leaves = layout.nodes.filter((node) => node.node.operator === 'read');

    expect(leaves.every((node) => node.x < join.x)).toBe(true);
    expect(layout.output).not.toBeNull();
    expect(layout.output!.x).toBeGreaterThan(join.x);
    expect(layout.edges.map((edge) => edge.role)).toEqual(['left', 'right']);
    expect(new Set(leaves.map((node) => node.y)).size).toBe(2);
  });

  it('reserves expanded card bounds across uneven nested branches without overlap', () => {
    const branch = (id: string): CanvasRelationalTreeNode =>
      relation(id, [
        { role: 'left', ordinal: 0, node: relation(`${id}-left`) },
        { role: 'right', ordinal: 1, node: relation(`${id}-right`) },
      ]);
    const root = relation('root', [
      { role: 'left', ordinal: 0, node: branch('upper') },
      { role: 'right', ordinal: 1, node: branch('lower') },
    ]);
    const sizes = new Map([
      ['root', { width: 420, height: 580 }],
      ['upper', { width: 420, height: 420 }],
      ['lower', { width: 420, height: 240 }],
    ]);
    const layout = layoutCanvasRelationalTree(root, sizes);
    expect(layout.output).not.toBeNull();
    for (const placed of layout.nodes) {
      expect(placed.height).toBe(sizes.get(placed.node.locator)?.height ?? 76);
      expect(placed.x + placed.width).toBeLessThan(layout.output!.x);
      expect(placed.y + placed.height).toBeLessThan(layout.height);
      for (const other of layout.nodes.filter((node) => node !== placed)) {
        const overlap =
          placed.x < other.x + other.width &&
          placed.x + placed.width > other.x &&
          placed.y < other.y + other.height &&
          placed.y + placed.height > other.y;
        expect(overlap, `${placed.node.locator} overlaps ${other.node.locator}`).toBe(false);
      }
    }
  });
  it('keeps Output without inventing connections for disconnected or empty instances', () => {
    const pending = [relation('first'), relation('second')];
    const positions = new Map([['second', { x: 300, y: 200 }]]);
    const layout = layoutCanvasRelationalTree(null, new Map(), positions, pending);
    expect(layout.output?.inputLocator).toBeNull();
    expect(layout.edges).toEqual([]);
    expect(layout.nodes).toHaveLength(2);
    expect(layout.nodes.find((node) => node.node.relationId === 'second')).toMatchObject(
      positions.get('second')!
    );
    expect(layout.width).toBeGreaterThan(300);
    expect(layout.height).toBeGreaterThan(200);
    const empty = layoutCanvasRelationalTree(null);
    expect(empty.nodes).toEqual([]);
    expect(empty.edges).toEqual([]);
    expect(empty.output?.inputLocator).toBeNull();
    expect(empty.width).toBeGreaterThan(empty.output!.x + empty.output!.width);
  });
  it('uses an explicit Output position without changing its producer', () => {
    const root = relation('source');
    const outputPosition = { x: 540, y: 260 };
    const layout = layoutCanvasRelationalTree(
      root,
      new Map(),
      new Map([[CANVAS_RELATIONAL_OUTPUT_POSITION_ID, outputPosition]])
    );
    expect(layout.output).toMatchObject({ ...outputPosition, inputLocator: root.locator });
  });
});
