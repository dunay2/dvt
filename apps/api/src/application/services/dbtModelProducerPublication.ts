/** Publish all authorized Canvas occurrences of one compiled dbt model from one result descriptor. */
import type {
  ConnectionRef,
  DbtProjectGraphProjection,
  WorkspaceDbtModelReference,
} from '@dvt/contracts';
import { projectExternalProducerAst } from '@dvt/postgres-projection';
import { createExternalProducerSignature } from '@dvt/substrait-analysis';

import type { DbtModelOutputTarget, IDbtModelOutputTypes } from '../ports/dbtModelOutputTypes.js';
import type { DbtModelProducer } from '../ports/dbtModelProducer.js';
import type { DbtProjectAnalysis } from '../ports/dbtProjectAnalysis.js';

import { dbtModelPublicationField, requiresDecimalEvidence } from './dbtModelPublicationFields.js';
import { sameConnection } from './dvtSourceCoverage.js';
import { hasPostgresSqlParameters } from './postgresSqlParameters.js';
import { parsePostgresTransformSqlStructure } from './postgresTransformSqlPolicy.js';

export type DbtModelOccurrence = Readonly<{
  nodeId: string;
  reference: WorkspaceDbtModelReference;
}>;

function assertPublishedFields(
  reference: WorkspaceDbtModelReference,
  model: DbtProjectGraphProjection['nodes'][number],
  connection: ConnectionRef
): void {
  const current = new Map(model.columns.map((column) => [column.name, column.dataType]));
  if (
    !sameConnection(reference.connectionRef, connection) ||
    !reference.fields.every((field) => current.get(field.name) === field.dataType)
  )
    throw new Error('The referenced model fields or execution connection changed.');
}

export async function publishDbtModelOccurrences(
  input: Readonly<{
    uniqueId: string;
    occurrences: readonly DbtModelOccurrence[];
    analysis: DbtProjectAnalysis;
    projection: DbtProjectGraphProjection;
    connection: ConnectionRef;
    verifiedTarget: DbtModelOutputTarget | undefined;
    outputTypes: IDbtModelOutputTypes;
    results: Map<string, DbtModelProducer>;
  }>
): Promise<void> {
  const { uniqueId, occurrences, analysis, projection, connection, verifiedTarget, outputTypes } =
    input;
  const model = projection.nodes.find(
    (node) => node.uniqueId === uniqueId && node.resourceType === 'model'
  );
  if (model == null)
    throw new Error('The referenced model fields or execution connection changed.');
  for (const { reference } of occurrences) assertPublishedFields(reference, model, connection);
  const sql = analysis.resources.find(
    (resource) => resource.uniqueId === uniqueId && resource.resourceType === 'model'
  )?.compiledSql;
  if (!sql?.trim()) throw new Error('Native dbt compilation did not return the selected model.');
  const parsed = await parsePostgresTransformSqlStructure(sql);
  if (parsed.status !== 'valid')
    throw new Error('A model producer must compile to one read-only SELECT.');
  if (hasPostgresSqlParameters(parsed.ast))
    throw new Error('A published dbt model cannot contain unbound SQL parameters.');
  const needsDescriptor = occurrences.some(({ reference }) =>
    reference.fields.some(requiresDecimalEvidence)
  );
  const decimals =
    needsDescriptor && verifiedTarget != null
      ? await outputTypes.describe(verifiedTarget, parsed.canonicalSql)
      : new Map();
  for (const { nodeId, reference } of occurrences) {
    const document = createExternalProducerSignature({
      relationId: reference.relationId,
      names: [reference.canvasId, uniqueId],
      fields: reference.fields.map((field) => dbtModelPublicationField(field, decimals)),
    });
    input.results.set(nodeId, {
      document,
      connection,
      projection: projectExternalProducerAst(document, parsed.ast),
      provenance: {
        canvasId: reference.canvasId,
        uniqueId,
        contentSetSha256: projection.projectRevision.contentSetSha256,
        analysisSha256: projection.analysisSha256,
      },
    });
  }
}
