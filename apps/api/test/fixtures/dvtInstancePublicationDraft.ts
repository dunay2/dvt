/** Build a shared worksheet model and physical source overrides through the current Flow contract. */
import {
  buildRelationalSourceObjectId,
  ConnectedSourceRefSchema,
  WorkspaceGraphAuthoringDraftSchema,
  type WorkspaceGraphAuthoringDraft,
} from '@dvt/contracts';

import { worksheetCanvasHarness } from '../application/services/worksheetCanvasModel.fixtures.js';

import { publicationHarness } from './dvtProjectionPublicationHarness.js';

const columns = [
  { name: 'id_tienda', type: 'integer', nullable: false },
  { name: 'fecha', type: 'date', nullable: false },
  { name: 'importe', type: 'numeric(12,2)', nullable: false },
];

export async function sharedDraft(): Promise<WorkspaceGraphAuthoringDraft> {
  const h = worksheetCanvasHarness();
  const page = h.physical.page;
  if (page.kind !== 'object-page') throw new Error('Expected physical catalog');
  page.objects[0]!.columns = columns;
  const sql = 'SELECT id_tienda, fecha, importe FROM raw.orders';
  const proposal = await h.query.execute({ ...h.input, sql }, h.context);
  if (proposal.status !== 'valid') throw new Error(JSON.stringify(proposal));
  return publicationHarness(proposal.draft, true).input.draft;
}

export async function dependentDraft(): Promise<WorkspaceGraphAuthoringDraft> {
  const draft = instanceDraft(instanceDraft(await sharedDraft(), 'tf'), 'gc');
  const h = worksheetCanvasHarness();
  const page = h.physical.page;
  if (page.kind !== 'object-page') throw new Error('Expected physical catalog');
  const sample = page.objects[0]!;
  page.objects = ['normalizada_gc', 'normalizada_tf'].map((name) => {
    const locator = {
      kind: 'relation' as const,
      catalog: 'analytics',
      schema: 'analytics',
      name,
      relationType: 'table' as const,
    };
    return {
      ...sample,
      locator,
      displayName: name,
      objectId: buildRelationalSourceObjectId(locator),
      columns,
    };
  });
  h.read.mockResolvedValue({ ...h.record, draftPayload: draft });
  const sql =
    'SELECT id_tienda, fecha, importe FROM analytics.normalizada_gc UNION ALL SELECT id_tienda, fecha, importe FROM analytics.normalizada_tf';
  const proposal = await h.query.execute(
    { ...h.input, modelId: 'total', name: 'Consolidado', sql },
    h.context
  );
  if (proposal.status !== 'valid') throw new Error(JSON.stringify(proposal));
  return publicationHarness(proposal.draft, true).input.draft;
}

export function instanceDraft(
  draft: WorkspaceGraphAuthoringDraft,
  id: 'tf' | 'gc'
): WorkspaceGraphAuthoringDraft {
  const original = draft.nodes.find((n) => n.role === 'input')!;
  const definition = draft.nodes.find((n) => n.role === 'transform')!;
  const ref = ConnectedSourceRefSchema.parse(original.metadata?.['connectedSourceRef']);
  const table = {
    ...original,
    id: 'source-' + id,
    name: 'ventas_' + id,
    metadata: {
      ...original.metadata,
      schema: 'canarias',
      tableName: id === 'tf' ? 'ventas_tenerife' : 'ventas_gran_canaria',
      tableIdentifier: 'ventas_' + id,
      connectedSourceRef: { ...ref, sourceObjectId: 'canarias.ventas_' + id },
      columns: columns.map((c) => (c.name === 'importe' ? { ...c, name: 'total' } : c)),
    },
  };
  const instance = {
    id,
    name: 'Ventas ' + id.toUpperCase(),
    pluginId: definition.pluginId,
    kind: definition.kind,
    role: definition.role,
    status: definition.status,
    tags: [],
    definitionId: definition.id,
    instancePublication: {
      materialized: 'table' as const,
      resultTarget: {
        schemaVersion: 'dvt-transform-result-target.v1' as const,
        connectionRef: { ...ref.connectionRef, provider: 'postgres' as const },
        schema: 'analytics',
        relation: 'normalizada_' + id,
      },
    },
    instanceSource: { nodeId: table.id, columns: { importe: 'total' } },
  };
  const y = id === 'tf' ? 300 : 600;
  const nodes = [...draft.nodes, table, instance];
  return WorkspaceGraphAuthoringDraftSchema.parse({
    ...draft,
    nodes,
    nodeIds: [...draft.nodeIds, table.id, instance.id],
    nodePositions: {
      ...draft.nodePositions,
      [table.id]: { x: 100, y },
      [instance.id]: { x: 400, y },
    },
  });
}
