/** Publish all authorized Canvas occurrences of one compiled dbt model from one result descriptor. */
import {
  WorkspaceDbtModelOutputObservationSchema,
  hasSameDbtModelFieldDeclarations,
  hasSameDbtModelOutput,
  type WorkspaceDbtModelOutputObservation,
  type ConnectionRef,
  type DbtProjectGraphProjection,
  type WorkspaceDbtModelReference,
} from '@dvt/contracts';
import { projectExternalProducerAst } from '@dvt/postgres-projection';
import { createExternalProducerSignature } from '@dvt/substrait-analysis';

import type { DbtModelOutputTarget, IDbtModelOutputTypes } from '../ports/dbtModelOutputTypes.js';
import type { DbtModelProducer } from '../ports/dbtModelProducer.js';
import type { DbtProjectAnalysis } from '../ports/dbtProjectAnalysis.js';

import { dbtModelPublicationField } from './dbtModelPublicationFields.js';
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
  if (
    !sameConnection(reference.connectionRef, connection) ||
    !hasSameDbtModelFieldDeclarations(reference.fields, model.columns)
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
  const outputDeclarations =
    verifiedTarget === undefined
      ? undefined
      : await outputTypes.describe(verifiedTarget, parsed.canonicalSql);
  for (const { nodeId, reference } of occurrences) {
    const document = createExternalProducerSignature({
      relationId: reference.relationId,
      names: [reference.canvasId, uniqueId],
      fields: reference.fields.map((field) => dbtModelPublicationField(field, outputDeclarations)),
    });
    const targetProjection = projectExternalProducerAst(document, parsed.ast);
    const observedOutput =
      outputDeclarations === undefined
        ? undefined
        : WorkspaceDbtModelOutputObservationSchema.parse({
            projectRevisionSha256: projection.projectRevision.contentSetSha256,
            analysisSha256: projection.analysisSha256,
            fields: targetProjection.projection.outputs.map(({ name, postgresType }) => ({
              name,
              postgresType: postgresType ?? null,
            })),
          });
    assertCurrentOutputObservation(reference.observedOutput, observedOutput);
    input.results.set(nodeId, {
      document,
      connection,
      projection: targetProjection,
      ...(observedOutput === undefined ? {} : { observedOutput }),
      provenance: {
        canvasId: reference.canvasId,
        uniqueId,
        contentSetSha256: projection.projectRevision.contentSetSha256,
        analysisSha256: projection.analysisSha256,
      },
    });
  }
}

function assertCurrentOutputObservation(
  expected: WorkspaceDbtModelOutputObservation | undefined,
  actual: WorkspaceDbtModelOutputObservation | undefined
): void {
  if (expected != null && !hasSameDbtModelOutput(expected, actual))
    throw new Error('The authorized dbt Model output observation has changed.');
}
