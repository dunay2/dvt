/** Owned concern: prove protected selection resolves source instances from the saved definition. */
import type { WorkspaceGraphAuthoringDraft } from '@dvt/contracts';
import { describe, expect, it } from 'vitest';

import { selectProtectedDvtTransforms } from '../../../src/application/services/dvtProtectedTransformSelection.js';
import {
  distinctDvtSourceDefinitions,
  requireDvtProjectedSourceCoverage,
} from '../../../src/application/services/dvtSourceCoverage.js';

describe('protected physical source coverage', () => {
  const ref = {
    schemaVersion: 'connected-source-ref.v1',
    connectionRef: {
      schemaVersion: 'connection-ref.v1',
      connectionId: 'warehouse',
      provider: 'postgres',
    },
    sourceObjectId: 'raw.orders',
  } as const;
  const node = {
    id: 'source',
    name: 'Orders',
    kind: 'dvt:source',
    pluginId: 'dvt',
    role: 'input' as const,
    status: 'idle' as const,
    tags: [],
    metadata: { schema: 'raw', tableName: 'sales', tableIdentifier: 'orders' },
  };
  const input = { sourceRef: ref, schema: 'raw', table: 'orders' };

  it('accepts the physical identifier and the legacy name only when no identifier is supplied', () => {
    requireDvtProjectedSourceCoverage([input], [{ node, ref }], true);
    const legacy = { ...node, metadata: { schema: 'raw', tableName: 'orders' } };
    requireDvtProjectedSourceCoverage([input], [{ node: legacy, ref }], true);
  });

  it.each([
    { schema: 'raw', table: 'sales' },
    { schema: 'other', table: 'orders' },
  ])(
    'rejects a different relation $schema.$table even for the same source reference',
    (relation) => {
      expect(() =>
        requireDvtProjectedSourceCoverage([{ ...input, ...relation }], [{ node, ref }], false)
      ).toThrow('protected terminal closure');
    }
  );

  it.each([null, ''])(
    'never falls back from an invalid explicit identifier %s',
    (tableIdentifier) => {
      const invalid = { ...node, metadata: { ...node.metadata, tableIdentifier } };
      expect(() =>
        requireDvtProjectedSourceCoverage(
          [{ ...input, table: 'sales' }],
          [{ node: invalid, ref }],
          true
        )
      ).toThrow('protected terminal closure');
    }
  );
});

describe('protected source instance selection', () => {
  it('retains both selected identities while reading one protected configuration', () => {
    const definition = {
      id: 'source',
      name: 'Orders',
      kind: 'dvt:source',
      pluginId: 'dvt',
      role: 'input' as const,
      status: 'idle' as const,
      tags: [],
      metadata: { schema: 'raw', tableName: 'orders' },
    };
    const instances = ['first', 'second'].map((id) => ({
      ...definition,
      id,
      sourceDefinitionId: definition.id,
      metadata: undefined,
    }));
    const model = {
      id: 'model',
      name: 'Model',
      pluginId: 'dvt',
      kind: 'transform',
      role: 'transform' as const,
      status: 'idle' as const,
      tags: [],
    };
    const draft: WorkspaceGraphAuthoringDraft = {
      canvas: { kind: 'dvt', title: 'Canvas' },
      nodes: [definition, ...instances, model],
      nodeIds: ['first', 'second', 'model'],
      nodePositions: { first: { x: 0, y: 0 }, second: { x: 10, y: 0 }, model: { x: 20, y: 0 } },
      edges: instances.map((n) => ({
        id: n.id,
        sourceId: n.id,
        targetId: model.id,
        relation: 'lineage',
      })),
    };
    const selection = selectProtectedDvtTransforms({
      draft,
      selectedNodeIds: draft.nodeIds,
      selectedEdgeIds: ['first', 'second'],
    });
    expect(selection.sources.map((n) => n.id)).toEqual(['first', 'second']);
    expect(selection.sources.every((n) => n.metadata?.['schema'] === 'raw')).toBe(true);
    expect(distinctDvtSourceDefinitions(selection.sources.map((node) => ({ node })))).toHaveLength(
      1
    );
    expect(instances[0]?.metadata).toBeUndefined();
    expect(() =>
      selectProtectedDvtTransforms({
        draft: { ...draft, nodes: [...instances, model] },
        selectedNodeIds: draft.nodeIds,
        selectedEdgeIds: ['first', 'second'],
      })
    ).toThrow();
  });
});
