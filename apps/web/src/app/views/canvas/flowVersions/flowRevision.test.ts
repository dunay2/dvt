/** Confirm the project boundary of one reviewed Flow. */
import { describe, expect, it } from 'vitest';
import type { FlowLayout, WorkspaceGraphAuthoringCanvasWorkspace as Flow } from '@dvt/contracts';
import { workspaceToDraft } from '../canvasProjectCanvasLifecycle';
import { reviseFlow } from './flowRevision';

const layout: FlowLayout = {
  viewport: { x: 12, y: -43, zoom: 0.6 },
  compact: true,
  files: false,
  settings: {
    palette: '#110000',
    gridColor: '#004422',
    gridSize: 18,
    gridVisible: true,
    snap: false,
    impact: true,
    columns: false,
  },
};
const prior: Flow = {
  canvas: { id: 'a', kind: 'graph', title: 'A' },
  nodes: [
    {
      id: 'one',
      name: 'One',
      role: 'transform',
      pluginId: 'dvt',
      kind: 'transform',
      status: 'idle',
      tags: [],
    },
  ],
  nodeIds: ['one'],
  nodePositions: { one: { x: 25, y: 110 } },
  edges: [],
};
const sibling: Flow = {
  canvas: { id: 'b', kind: 'graph', title: 'B' },
  nodes: [],
  nodeIds: [],
  nodePositions: {},
  edges: [],
};
const revision: Flow = {
  canvas: { ...prior.canvas, title: 'Old', layout },
  nodes: [...prior.nodes, { ...prior.nodes[0]!, id: 'two', name: 'Two' }],
  nodeIds: ['one', 'two'],
  nodePositions: { one: { x: 1, y: 2 }, two: { x: 102, y: 34 } },
  edges: [{ id: 'e', sourceId: 'one', targetId: 'two', relation: 'lineage' }],
};
const draft = workspaceToDraft(prior, [prior, sibling]);
const positions = { one: { x: -2, y: -3 } };
const save = { kind: 'save', flowId: 'a', layout } as const;
const restore = { kind: 'restore', flowId: 'a', flow: revision } as const;

describe('reviseFlow', () => {
  it('keeps mandatory requirements when assigning and clearing a stage', () => {
    const active = {
      ...revision,
      edges: [],
      canvas: {
        ...revision.canvas,
        publicationRequirements: [{ publicationId: 'two', requires: ['one'] }],
        publicationStages: [['one']],
      },
    };
    const original = workspaceToDraft(active, [active, sibling]);
    const change = { kind: 'stage', flowId: 'a', publicationId: 'two', stage: 2 } as const;
    const updated = reviseFlow(original, active.nodePositions, change)!;
    expect(updated.canvas.publicationStages).toEqual([['one'], ['two']]);
    expect(
      reviseFlow(updated, active.nodePositions, { ...change, stage: 0 })?.canvas
        .publicationRequirements
    ).toEqual(active.canvas.publicationRequirements);
    expect(updated.canvases?.[1]).toEqual(sibling);
    expect(reviseFlow(updated, active.nodePositions, { ...change, stage: 0 })).toEqual(original);
    expect(
      reviseFlow(updated, active.nodePositions, {
        kind: 'requirement',
        flowId: 'a',
        publicationId: 'one',
        predecessorId: 'two',
        required: true,
      })
    ).toBeNull();
  });
  it('refuses a prerequisite that would make a downstream publication exceed the limit', () => {
    const active: Flow = {
      ...revision,
      edges: [],
      nodes: ['one', 'two', 'three', 'four'].map((id) => ({ ...prior.nodes[0]!, id, name: id })),
      nodeIds: ['one', 'two', 'three', 'four'],
      nodePositions: { ...revision.nodePositions, three: { x: 1, y: 1 }, four: { x: 2, y: 2 } },
      canvas: {
        ...revision.canvas,
        publicationRequirements: [
          { publicationId: 'three', requires: ['two'] },
          { publicationId: 'two', requires: ['one'] },
        ],
      },
    };
    const original = workspaceToDraft(active, [active, sibling]);
    expect(
      reviseFlow(original, active.nodePositions, {
        kind: 'requirement',
        flowId: 'a',
        publicationId: 'one',
        predecessorId: 'four',
        required: true,
      })
    ).toBeNull();
  });

  it('changes only the active publication policy and refuses a cycle', () => {
    const active: Flow = { ...revision, edges: [] };
    const original = workspaceToDraft(active, [active, sibling]);
    const change = {
      kind: 'requirement',
      flowId: 'a',
      publicationId: 'two',
      predecessorId: 'one',
      required: true,
    } as const;
    const updated = reviseFlow(original, active.nodePositions, change)!;
    expect(updated.canvas.publicationRequirements).toEqual([
      { publicationId: 'two', requires: ['one'] },
    ]);
    expect(updated.canvases?.[0]?.canvas).toEqual(updated.canvas);
    expect(updated.canvases?.[1]).toEqual(sibling);
    expect(
      reviseFlow(updated, active.nodePositions, {
        ...change,
        publicationId: 'one',
        predecessorId: 'two',
      })
    ).toBeNull();
    expect(reviseFlow(original, active.nodePositions, { ...change, flowId: 'b' })).toBeNull();
    expect(reviseFlow(updated, active.nodePositions, { ...change, required: false })).toEqual(
      original
    );
  });
  it('captures the current positions and presentation without consulting another graph', () => {
    const edited = { ...prior, canvas: { ...prior.canvas, layout }, nodePositions: positions };
    expect(reviseFlow(draft, positions, save)).toEqual(workspaceToDraft(edited, [edited, sibling]));
    expect(draft.nodePositions).toEqual({ one: { x: 25, y: 110 } });
    expect(reviseFlow(draft, positions, { ...save, flowId: 'b' })).toBeNull();
  });
  it('replaces only the reviewed Flow and updates the active mirror with its actual edges and positions', () => {
    expect(reviseFlow(draft, positions, restore)).toEqual(
      workspaceToDraft(revision, [revision, sibling])
    );
    expect(reviseFlow(draft, positions, { ...restore, flowId: 'b' })).toBeNull();
    expect(
      reviseFlow(draft, positions, { ...restore, flow: { ...revision, nodePositions: {} } })
    ).toBeNull();
  });
  it('keeps the active Flow when confirming a different document', () => {
    const inactive = workspaceToDraft(sibling, [prior, sibling]);
    expect(reviseFlow(inactive, {}, restore)).toEqual(
      workspaceToDraft(sibling, [revision, sibling])
    );
  });
  it('restores the publication policy of the reviewed graph in both directions', () => {
    const policy = {
      publicationRequirements: [{ publicationId: 'two', requires: ['one'] }],
      publicationStages: [['one'], ['two']],
    };
    const governed = { environmentId: 'dev', defaultPermission: 'read' as const };
    const current = {
      ...revision,
      canvas: { ...revision.canvas, ...policy, ...governed },
    };
    const project = workspaceToDraft(current, [current, sibling]);
    const earlier = { ...prior, canvas: { ...prior.canvas, ...governed } };
    const restored = reviseFlow(project, current.nodePositions, { ...restore, flow: prior });
    expect(restored).toEqual(workspaceToDraft(earlier, [earlier, sibling]));
    const reviewed = { ...revision, canvas: { ...revision.canvas, ...policy } };
    expect(reviseFlow(restored!, prior.nodePositions, { ...restore, flow: reviewed })).toEqual(
      project
    );
    const invalid = { ...prior, canvas: { ...prior.canvas, ...policy } };
    expect(reviseFlow(project, current.nodePositions, { ...restore, flow: invalid })).toBeNull();
  });
  it('keeps access, kind and environment governed by the current project', () => {
    const canvas = {
      ...revision.canvas,
      defaultPermission: 'write' as const,
      kind: 'other',
      environmentId: 'prod',
    };
    expect(
      reviseFlow(draft, positions, { ...restore, flow: { ...revision, canvas } })?.canvas
    ).toEqual(revision.canvas);
  });
  it('refuses to take a producer away from another Flow', () => {
    const dependent = {
      ...sibling,
      nodes: [{ ...prior.nodes[0]!, id: 'instance', definitionId: 'one' }],
    };
    const current = workspaceToDraft(prior, [prior, dependent]);
    expect(
      reviseFlow(current, positions, { ...restore, flow: { ...sibling, canvas: prior.canvas } })
    ).toBeNull();
  });
});
