import { describe, expect, it } from 'vitest';
import { sourceNode, transformNode, edge } from './CanvasRelationalTreeWorkbench.test-support';
import { resolveDvtSubstraitJoinEntry } from './canvasDvtSubstraitJoinSourceResolution';
import { createCanvasDvtInitialJoinDraft } from './canvasDvtInitialJoinModel';
import { applyDvtSubstraitSemanticDocument } from './canvasDvtTransformAuthoringAuthority';
import { encodeDvtSubstraitSemanticDocument } from './canvasDvtSubstraitSemanticDocument';
import { hasConnectedRelationInputs } from './canvasConnectedRelationInputs';

function graph(): {
  targetNode: ReturnType<typeof transformNode>;
  nodes: ReturnType<typeof sourceNode>[];
  edges: ReturnType<typeof edge>[];
} {
  const targetNode = transformNode();
  const nodes = [
    sourceNode('a', 'one', 'customer_id', 'integer'),
    sourceNode('b', 'two', 'customer_id', 'int4'),
    targetNode,
  ];
  const edges = [edge('a'), edge('b')];
  return { targetNode, nodes, edges };
}

describe('initial JOIN graph resolution', () => {
  it('resolves typed physical inputs independently of node and edge order', () => {
    const args = graph();
    const before = structuredClone(args);
    const entry = resolveDvtSubstraitJoinEntry(args)!;
    expect(entry.inputs.map((input) => input.nodeId)).toEqual(['a', 'b']);
    expect(
      entry.inputs.every((input) => input.fields.every((field) => field.joinDataType === 'i32'))
    ).toBe(true);
    expect(
      resolveDvtSubstraitJoinEntry({
        ...args,
        nodes: [...args.nodes].reverse(),
        edges: [...args.edges].reverse(),
      })
    ).toEqual(entry);
    expect(args).toEqual(before);
  });

  it('checks persisted source provenance and schemas, not relation IDs encoded from node names', () => {
    const args = graph();
    const entry = resolveDvtSubstraitJoinEntry(args)!;
    const draft = createCanvasDvtInitialJoinDraft(entry.inputs, entry.pair, entry.targetNodeId)!;
    args.targetNode = applyDvtSubstraitSemanticDocument(
      args.targetNode,
      encodeDvtSubstraitSemanticDocument(draft)
    );
    expect(
      resolveDvtSubstraitJoinEntry({ ...args, requirePersistedAuthority: true })
    ).not.toBeNull();
    args.nodes[0] = sourceNode('a', 'changed-table', 'customer_id', 'integer');
    expect(resolveDvtSubstraitJoinEntry({ ...args, requirePersistedAuthority: true })).toBeNull();
  });

  it('preserves both saved integer Reads when two candidates claim the same physical source', () => {
    const entry = resolveDvtSubstraitJoinEntry(graph())!;
    const draft = createCanvasDvtInitialJoinDraft(entry.inputs, entry.pair, entry.targetNodeId)!;
    const saved = structuredClone(draft);
    const competingSource = { ...entry.left, nodeId: 'another-node-with-the-same-source' };
    expect(hasConnectedRelationInputs(draft, entry.inputs)).toBe(true);
    expect(hasConnectedRelationInputs(draft, [...entry.inputs, competingSource])).toBe(false);
    expect(draft).toEqual(saved);
  });

  it.each([
    'missing-edge',
    'ambiguous-input',
    'connection',
    'unsupported-type',
    'wrong-target',
    'unrelated-fields',
  ] as const)('rejects invalid initial graph: %s', (fault) => {
    const args = graph();
    if (fault === 'missing-edge') args.edges.pop();
    if (fault === 'ambiguous-input') {
      args.nodes.push(sourceNode('c', 'third'));
      args.edges.push(edge('c'));
    }
    if (fault === 'connection')
      args.nodes[1] = {
        ...args.nodes[1]!,
        metadata: {
          ...args.nodes[1]!.metadata,
          connectedSourceRef: {
            schemaVersion: 'connected-source-ref.v1',
            connectionRef: {
              schemaVersion: 'connection-ref.v1',
              connectionId: 'other',
              provider: 'postgres',
            },
            sourceObjectId: 'public.two',
          },
        },
      };
    if (fault === 'unsupported-type')
      args.nodes[1] = {
        ...args.nodes[1]!,
        metadata: {
          ...args.nodes[1]!.metadata,
          columns: [{ name: 'id', type: 'unknown', nullable: true }],
        },
      };
    if (fault === 'wrong-target') args.targetNode = sourceNode('transform', 'source');
    if (fault === 'unrelated-fields') args.nodes[0] = sourceNode('a', 'one', 'order_id', 'integer');
    expect(resolveDvtSubstraitJoinEntry(args)).toBeNull();
  });
});
