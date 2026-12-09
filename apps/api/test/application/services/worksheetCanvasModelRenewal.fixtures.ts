/** Re-select a verified file producer shared by two existing Canvas placements. */
import {
  WorksheetCanvasModelObservationSchema,
  WorksheetCanvasModelRequestSchema,
  WorkspaceDbtModelOutputObservationSchema,
  type WorksheetCanvasModelObservation,
  type WorksheetCanvasModelRequest,
  type WorkspaceDbtModelOutputObservation,
  type WorkspaceDbtModelReference,
  type WorkspaceGraphAuthoringNode,
} from '@dvt/contracts';
import { sha256HexUtf8 } from '@dvt/crypto';
import { renderPostgresAst } from '@dvt/postgres-projection';

import { parsePostgresTransformSqlStructure } from '../../../src/application/services/postgresTransformSqlPolicy.js';
import { appendWorksheetFileModel } from '../../../src/application/services/worksheetCanvasFileModel.js';

import { fixture, node, reference } from './dbtModelProducer.fixtures.js';
import {
  worksheetCanvasHarness,
  type WorksheetCanvasHarness,
} from './worksheetCanvasModel.fixtures.js';

type WorksheetRenewalHarness = {
  h: WorksheetCanvasHarness;
  file: ReturnType<typeof fixture>;
  input: WorksheetCanvasModelRequest;
  selection: Extract<WorksheetCanvasModelObservation, { kind: 'dbt-model' }>;
  retained: ReturnType<typeof appendWorksheetFileModel>;
  instances: WorkspaceGraphAuthoringNode[];
  previous: WorkspaceDbtModelOutputObservation;
  current: WorkspaceDbtModelReference;
};

export async function worksheetRenewalHarness(): Promise<WorksheetRenewalHarness> {
  const h = worksheetCanvasHarness();
  const declared: WorkspaceDbtModelReference = {
    ...reference,
    fields: [
      { ...reference.fields[0] },
      { fieldId: 'assigned-country', name: 'country', dataType: 'text', nullable: true },
    ],
  };
  const file = fixture('SELECT client_id, country FROM raw.client', declared);
  const selectedNode = { ...node, metadata: { dbtModelReference: declared } };
  const producer = (await file.resolver.resolve([selectedNode], h.context)).get(node.id)!;
  const descriptor = producer.observedOutput!;
  const previous = WorkspaceDbtModelOutputObservationSchema.parse({
    ...descriptor,
    projectRevisionSha256: 'c'.repeat(64),
    analysisSha256: 'd'.repeat(64),
  });
  const retained = appendWorksheetFileModel(h.draft, { ...declared, observedOutput: previous });
  const instances = ['first', 'second'].map((id) => {
    const { metadata: _metadata, ...identity } = retained.node;
    return { ...identity, id, definitionId: retained.node.id };
  });
  h.record.draftPayload = {
    ...retained.draft,
    nodes: [retained.node, ...instances],
    nodeIds: instances.map(({ id }) => id),
    nodePositions: { first: { x: 10, y: 30 }, second: { x: 90, y: 110 } },
  };
  const current = { ...declared, observedOutput: descriptor };
  const parsed = await parsePostgresTransformSqlStructure(
    await renderPostgresAst(producer.projection.ast)
  );
  if (parsed.status !== 'valid') throw new Error('Expected the compiled producer SQL.');
  const selection = WorksheetCanvasModelObservationSchema.parse({
    kind: 'dbt-model',
    alias: 'current_clients',
    reference: current,
    projectRevisionSha256: descriptor.projectRevisionSha256,
    analysisSha256: descriptor.analysisSha256,
    binding: { kind: 'compiled', sqlSha256: sha256HexUtf8(parsed.canonicalSql) },
  });
  if (selection.kind !== 'dbt-model') throw new Error('Expected a dbt model selection.');
  const input = WorksheetCanvasModelRequestSchema.parse({
    ...h.input,
    connectionRef: declared.connectionRef,
    sql: `SELECT country FROM (\n${parsed.canonicalSql}\n) AS current_clients`,
    models: [selection],
  });
  h.modelProducers.resolve.mockImplementation((nodes, context) =>
    file.resolver.resolve(nodes, context)
  );
  h.getConnection.mockResolvedValue({ ...h.connection, id: declared.connectionRef.connectionId });
  return { h, file, input, selection, retained, instances, previous, current };
}
