import { describe, expect, it } from 'vitest';
import { DvtSubstraitSemanticDocumentV1Schema } from '@dvt/contracts';
import documents from '../../../../../../packages/@dvt/postgres-projection/test/fixtures/inner-join-documents.json';
import { buildDvtNode, buildJoinWarehouseSourceNode } from './DvtAuthoringFields.test-fixtures';
import { applyDvtSubstraitSemanticDocument } from './canvasDvtTransformAuthoringAuthority';
import { buildProtectedDvtPreviewProjection } from './canvasDvtPreviewProjection';

function fixture(): Parameters<typeof buildProtectedDvtPreviewProjection>[0] {
  const document = DvtSubstraitSemanticDocumentV1Schema.parse(documents.two);
  const sources = document.sidecar.relations
    .filter((relation) => relation.sourceRef !== undefined)
    .map((relation) => ({
      ...buildJoinWarehouseSourceNode({
        id: relation.relationId,
        table: relation.displayName!,
        columns: [],
      }),
      metadata: {
        connectedSourceRef: relation.sourceRef,
        schema: 'raw',
        tableName: relation.displayName,
      },
    }));
  const transform = applyDvtSubstraitSemanticDocument(
    buildDvtNode('dvt:transform', { config: { materialized: 'ephemeral' } }),
    document
  );
  const sink = buildDvtNode('dvt:sink', { config: { schema: 'analytics', table: 'orders' } });
  return {
    canvasId: 'canvas',
    canonicalNodes: [...sources, transform, sink],
    workspaceNodeIds: [],
    canonicalEdges: [
      ...sources.map((source) => ({
        id: source.id,
        sourceId: source.id,
        targetId: transform.id,
        relation: 'lineage' as const,
      })),
      { id: 'publication', sourceId: transform.id, targetId: sink.id, relation: 'lineage' },
    ],
    selectionIntent: { mode: 'explicit', nodeIds: [sink.id] },
  };
}

describe('Protected explicit Sink Preview intent', () => {
  it('keeps the selected destination visible and invalidates the plan when only a requirement changes', () => {
    const input = fixture();
    const transform = input.canonicalNodes.at(-2)!;
    const alternate = { ...transform, id: 'quality', name: 'Calidad' };
    const setup = {
      ...input,
      canonicalNodes: [...input.canonicalNodes, alternate],
      canonicalEdges: [
        ...input.canonicalEdges,
        ...input.canonicalEdges
          .slice(0, -1)
          .map((edge) => ({ ...edge, id: 'q-' + edge.id, targetId: alternate.id })),
      ],
    };
    const publicationRequirements = [{ publicationId: 'dvt-sink', requires: ['quality'] }];
    const missing = buildProtectedDvtPreviewProjection({ ...setup, publicationRequirements });
    expect(missing).toMatchObject({
      ok: false,
      review: { selected: [{ id: 'dvt-sink' }], missing: ['quality'] },
    });
    const both = {
      ...setup,
      selectionIntent: { mode: 'explicit' as const, nodeIds: ['dvt-sink', 'quality'] },
    };
    const prior = buildProtectedDvtPreviewProjection(both);
    const guarded = buildProtectedDvtPreviewProjection({ ...both, publicationRequirements });
    expect(guarded).toMatchObject({ ok: true, review: { requirements: publicationRequirements } });
    if (!prior.ok || !guarded.ok) throw new Error('Expected both outputs');
    expect(guarded.draftSignature).not.toEqual(prior.draftSignature);
    expect(guarded.selection).toEqual(prior.selection);
  });
  it('lists admitted final outputs when an explicit choice addresses an input', () => {
    const input = fixture();
    const source = input.canonicalNodes[0]!;
    const sink = input.canonicalNodes.at(-1)!;
    expect(
      buildProtectedDvtPreviewProjection({
        ...input,
        selectionIntent: { mode: 'explicit', nodeIds: [source.id] },
      })
    ).toEqual({
      ok: false,
      cause: 'protected_path_required',
      outputCandidates: [{ id: sink.id, name: sink.name }],
    });
  });
  it('reviews only the selected branch and its configured destination', () => {
    const input = fixture();
    const sink = input.canonicalNodes.at(-1)!;
    const transform = input.canonicalNodes.at(-2)!;
    const alternate = { ...transform, id: 'alternate', name: 'Directo' };
    const result = buildProtectedDvtPreviewProjection({
      ...input,
      canonicalNodes: [...input.canonicalNodes, alternate],
      canonicalEdges: [
        ...input.canonicalEdges,
        ...input.canonicalEdges.slice(0, -1).map((edge) => ({
          ...edge,
          id: 'other-' + edge.id,
          targetId: alternate.id,
        })),
      ],
    });
    expect(result).toMatchObject({
      ok: true,
      review: {
        outputs: [{ id: sink.id }, { id: alternate.id }],
        selected: [
          {
            id: sink.id,
            modelId: transform.id,
            model: transform.name,
            target: 'analytics.orders',
          },
        ],
      },
    });
    if (!result.ok) throw new Error(result.cause);
    expect([...result.review.selected[0]!.sources].sort()).toEqual(
      input.canonicalNodes
        .slice(0, -2)
        .map((node) => node.name)
        .sort()
    );
    expect(result.scopedNodeIds).not.toContain(alternate.id);
  });

  it('selects the Sink with its full semantic closure and invalidates on destination edits', () => {
    const input = fixture();
    const result = buildProtectedDvtPreviewProjection(input);
    expect(result).toMatchObject({
      ok: true,
      selection: { mode: 'upstream', nodeIds: ['dvt-sink'] },
      requestedRootNodeIds: ['dvt-sink'],
      derivedDependencyNodeIds: expect.arrayContaining(['dvt-transform']),
    });
    if (!result.ok) throw new Error(result.cause);
    expect(result.scopedNodeIds).toEqual(input.canonicalNodes.map((node) => node.id).sort());
    expect(
      buildProtectedDvtPreviewProjection({
        ...input,
        canonicalEdges: [...input.canonicalEdges].reverse(),
      })
    ).toEqual(result);
    const updated = buildProtectedDvtPreviewProjection({
      ...input,
      canonicalNodes: input.canonicalNodes.map((node) =>
        node.kind !== 'dvt:sink'
          ? node
          : { ...node, metadata: { config: { schema: 'analytics', table: 'another' } } }
      ),
    });
    expect(updated.ok && updated.draftSignature).not.toBe(result.draftSignature);
  });
  it.each(['missing input', 'extra input', 'multiple sinks'] as const)(
    'rejects %s rather than shrinking the closure',
    (scenario) => {
      const input = fixture();
      const edges =
        scenario === 'missing input'
          ? input.canonicalEdges.slice(0, -1)
          : [...input.canonicalEdges];
      if (scenario === 'extra input')
        edges.push({ ...input.canonicalEdges[0]!, id: 'extra', targetId: 'dvt-sink' });
      const nodes =
        scenario === 'multiple sinks'
          ? [...input.canonicalNodes, { ...input.canonicalNodes.at(-1)!, id: 'second-sink' }]
          : input.canonicalNodes;
      if (scenario === 'multiple sinks')
        edges.push({
          id: 'second-publication',
          sourceId: 'dvt-transform',
          targetId: 'second-sink',
          relation: 'lineage',
        });
      expect(
        buildProtectedDvtPreviewProjection({
          ...input,
          canonicalNodes: nodes,
          canonicalEdges: edges,
        }).ok
      ).toBe(false);
    }
  );
});

function sharedInputSelection(nodeIds: string[]): ReturnType<typeof fixture> {
  const input = fixture();
  const model = input.canonicalNodes.at(-2)!;
  const models = ['gc', 'tf', 'lz'].map((id) => ({ ...model, id, name: id }));
  const incoming = input.canonicalEdges.slice(0, -1);
  return {
    ...input,
    canonicalNodes: [...input.canonicalNodes, ...models],
    canonicalEdges: [
      ...input.canonicalEdges,
      ...models.flatMap(({ id }) =>
        incoming.map((edge) => ({ ...edge, id: id + '-' + edge.id, targetId: id }))
      ),
    ],
    selectionIntent: { mode: 'explicit', nodeIds },
  };
}

describe('Protected Flow output sets', () => {
  it('unifies the three complete JOIN closures without depending on click order', () => {
    const input = sharedInputSelection(['tf', 'dvt-sink', 'gc']);
    const result = buildProtectedDvtPreviewProjection(input);
    if (!result.ok) throw new Error(result.cause);
    const roots = ['dvt-sink', 'gc', 'tf'];
    expect(result.selection).toEqual({ mode: 'upstream', nodeIds: roots });
    expect(result.review.selected.map((item) => item.id)).toEqual(roots);
    expect(result.derivedDependencyNodeIds).toEqual(
      input.canonicalNodes
        .slice(0, 3)
        .map((item) => item.id)
        .sort()
    );
    expect(result.scopedNodeIds).toEqual([...roots, ...result.derivedDependencyNodeIds].sort());
    const reversed = buildProtectedDvtPreviewProjection(sharedInputSelection(roots));
    expect(reversed.ok && reversed.draftSignature).toBe(result.draftSignature);
    const parallel = buildProtectedDvtPreviewProjection({
      ...input,
      selectionIntent: { mode: 'explicit', nodeIds: roots, maxParallel: 2 },
    });
    expect(parallel).toMatchObject({ ok: true, review: { maxParallel: 2 } });
    expect(parallel.ok && parallel.draftSignature).not.toBe(result.draftSignature);
    const edit = (id: string): ReturnType<typeof buildProtectedDvtPreviewProjection> =>
      buildProtectedDvtPreviewProjection({
        ...input,
        canonicalNodes: input.canonicalNodes.map((node) =>
          node.id === id ? { ...node, name: 'changed' } : node
        ),
      });
    expect(edit('lz')).toMatchObject({ draftSignature: result.draftSignature });
    for (const id of roots) {
      const updated = edit(id);
      expect(updated.ok).toBe(true);
      expect(updated.ok && updated.draftSignature).not.toBe(result.draftSignature);
    }
  });
  it.each([
    ['four outputs', ['dvt-sink', 'gc', 'tf', 'lz']],
    ['duplicate', ['gc', 'gc']],
    ['unavailable', ['tf', 'other']],
    ['non-terminal', ['gc', 'dvt-transform']],
    ['empty', []],
  ] as const)('rejects %s without silently narrowing the selection', (_name, ids) => {
    expect(buildProtectedDvtPreviewProjection(sharedInputSelection([...ids]))).toMatchObject({
      ok: false,
      cause: 'protected_path_required',
    });
  });

  it.each([0, 1.5, 3])('rejects a limit of %s for two selected outputs', (maxParallel) => {
    const nodeIds = ['gc', 'tf'];
    const result = buildProtectedDvtPreviewProjection({
      ...sharedInputSelection(nodeIds),
      selectionIntent: { mode: 'explicit', nodeIds, maxParallel },
    });
    expect(result).toMatchObject({ ok: false, cause: 'protected_path_required' });
  });
});
