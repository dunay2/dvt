/** Exercise a Model editor seed over two filtered publications with their actual producer identities. */
import {
  projectModelSqlSource,
  projectSubstraitToPostgresSql,
  type ModelSqlSourceContext,
  type ModelSqlSourceInput,
  type SubstraitPostgresAstProjection,
} from '@dvt/postgres-projection';
import type { SubstraitDocument } from '@dvt/substrait-analysis';

import type { ModelSqlPublishedInput } from '../../../src/application/ports/canvasModelSql.js';
import { producerModelSqlPublication } from '../../../src/application/services/canvasModelSqlPublications.js';
import { bindModelSqlReadInputs } from '../../../src/application/services/canvasModelSqlReadInputs.js';

import { compileModelSource } from './modelSqlSourceEquivalence.fixtures.js';

type PreparedModel = Readonly<{
  publication: ModelSqlPublishedInput;
  projection: Readonly<{ document: SubstraitDocument; projection: SubstraitPostgresAstProjection }>;
}>;

async function prepareModel(
  name: string,
  sql: string,
  input: ModelSqlSourceInput
): Promise<PreparedModel> {
  if (!('sourceRef' in input.source)) throw new Error('Expected physical fixture input.');
  const document = await compileModelSource(sql, { inputs: [input] });
  const node = {
    id: name,
    name,
    kind: 'transform',
    pluginId: 'dvt',
    role: 'transform' as const,
    status: 'idle' as const,
    tags: [],
  };
  return {
    publication: producerModelSqlPublication(node, document, input.source.sourceRef.connectionRef),
    projection: { document, projection: await projectSubstraitToPostgresSql(document) },
  };
}

export async function projectFilteredModelJoin(context: ModelSqlSourceContext): Promise<{
  editable: string;
  execution: string;
  resumedProducers: string[];
}> {
  const [customers, orders] = context.inputs;
  if (!customers || !orders) throw new Error('Expected both native fixture inputs.');
  const models = await Promise.all([
    prepareModel(
      'clientes',
      'SELECT client_id, country FROM client WHERE country IS NOT NULL',
      customers
    ),
    prepareModel(
      'pedidos',
      'SELECT client_id, amount FROM orders WHERE amount IS NOT NULL',
      orders
    ),
  ]);
  const publications = models.map((model) => model.publication);
  const authored =
    'SELECT i0.country AS market, i1.amount FROM clientes AS i0 JOIN pedidos AS i1 ON i0.client_id = i1.client_id';
  const saved = await compileModelSource(authored, {
    inputs: publications.map(({ input }) => input),
  });
  const occurrences = bindModelSqlReadInputs(publications, [saved]).map(({ input }) => input);
  const editable = await projectModelSqlSource(saved, occurrences);
  const reopened = { inputs: occurrences, currentDocument: saved };
  const compiled = await compileModelSource(editable, reopened);
  const resumedDraft = await compileModelSource(authored, reopened);
  const byProducer = new Map(
    models.map(({ publication, projection }) => [publication.input.nodeId, projection])
  );
  const bindings = new Map(
    compiled.sidecar.relations.flatMap(({ producerRef, relationId }) => {
      if (producerRef == null) return [];
      const producer = byProducer.get(producerRef.nodeId);
      if (!producer) throw new Error('Compiled Read lost its prepared producer identity.');
      return [[relationId, producer] as const];
    })
  );
  const { sql: execution } = await projectSubstraitToPostgresSql(compiled, bindings);
  const resumedProducers = resumedDraft.sidecar.relations.flatMap(({ producerRef }) =>
    producerRef == null ? [] : [producerRef.nodeId]
  );
  return { editable, execution, resumedProducers };
}

export async function reopenRepeatedModelInputs(
  context: ModelSqlSourceContext,
  keepPublishedName: boolean
): Promise<{
  titles: string[];
  editable: string;
  authored: string;
  compile: (sql: string) => Promise<SubstraitDocument>;
}> {
  const { publication } = await prepareModel(
    'clientes',
    'SELECT client_id, country FROM client',
    context.inputs[0]!
  );
  const left = keepPublishedName ? 'clientes' : 'shipping';
  const authored = `SELECT ${left}.country FROM clientes AS ${left} JOIN clientes AS billing ON ${left}.client_id = billing.client_id`;
  const saved = await compileModelSource(authored, { inputs: [publication.input] });
  const inputs = bindModelSqlReadInputs([publication], [saved]).map(({ input }) => input);
  const reopened = { inputs, currentDocument: saved };
  return {
    titles: inputs.map((input) => input.sqlName).sort(),
    editable: await projectModelSqlSource(saved, inputs),
    authored,
    compile: (sql: string) => compileModelSource(sql, reopened),
  };
}
