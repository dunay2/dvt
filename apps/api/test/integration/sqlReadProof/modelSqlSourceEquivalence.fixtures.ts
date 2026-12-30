/** Rebuild each native SQL fixture from its saved protected namespace for the PostgreSQL oracle. */
import { jcsCanonicalize } from '@dvt/crypto';
import {
  compileModelSqlSource,
  projectModelSqlSource,
  projectSubstraitToPostgresSql,
  type ModelSqlSourceContext,
  type ModelSqlSourceInput,
} from '@dvt/postgres-projection';
import { deriveSubstraitSchemas, type SubstraitDocument } from '@dvt/substrait-analysis';

import { parsePostgresTransformSqlStructure } from '../../../src/application/services/postgresTransformSqlPolicy.js';

type Scenario = Readonly<{ sql: string; quotedInput?: boolean; publicationSubset?: boolean }>;

export async function compileModelSource(
  sql: string,
  context: ModelSqlSourceContext
): Promise<SubstraitDocument> {
  const parsed = await parsePostgresTransformSqlStructure(sql);
  if (parsed.status !== 'valid') throw new Error(JSON.stringify(parsed.diagnostics));
  return compileModelSqlSource(parsed.ast, context).document;
}

async function prepareScenario(
  context: ModelSqlSourceContext,
  scenario: Scenario
): Promise<ModelSqlSourceContext> {
  const inputs = context.inputs.map((input) =>
    scenario.quotedInput && input.sqlName === 'client'
      ? { ...input, sqlName: 'ClientModels' }
      : input
  );
  if (!scenario.publicationSubset) return { inputs };
  const currentDocument = await compileModelSource('SELECT * FROM client', { inputs });
  const retainedRead = [...deriveSubstraitSchemas(currentDocument).index.relations.values()].find(
    (entry) => entry.relation.relType.case === 'read'
  )!;
  const input = inputs[0]!;
  return {
    currentDocument,
    inputs: [
      {
        ...input,
        columns: input.columns.filter((column) => column.name === 'country'),
        source: { ...input.source, columns: input.columns },
        retainedRead,
      },
    ],
  };
}

function physicalOccurrences(
  document: SubstraitDocument,
  inputs: readonly ModelSqlSourceInput[]
): readonly ModelSqlSourceInput[] {
  const { index } = deriveSubstraitSchemas(document);
  const reads = [...index.relations.values()].filter(
    (entry) => entry.relation.relType.case === 'read'
  );
  return reads.map((retainedRead, ordinal) => {
    const source = inputs.find(
      (input) =>
        'sourceRef' in input.source &&
        jcsCanonicalize(input.source.sourceRef) === jcsCanonicalize(retainedRead.binding.sourceRef)
    );
    if (source == null)
      throw new Error('Native oracle Read must belong to a declared physical fixture.');
    return { ...source, sqlName: `logical_${ordinal}`, retainedRead };
  });
}

export async function physicalRoundTrip(
  context: ModelSqlSourceContext,
  scenario: Scenario
): Promise<readonly Readonly<{ sql: string }>[]> {
  const prepared = await prepareScenario(context, scenario);
  const currentDocument = await compileModelSource(scenario.sql, prepared);
  const inputs = physicalOccurrences(currentDocument, prepared.inputs);
  const editable = await projectModelSqlSource(currentDocument, inputs);
  const rebound = await compileModelSource(editable, { inputs, currentDocument });
  return Promise.all(
    [currentDocument, rebound].map((document) => projectSubstraitToPostgresSql(document))
  );
}
