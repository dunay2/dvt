/** One compositional PostgreSQL target, driven by canonical Substrait analysis. */
import {
  deriveSubstraitSchemas,
  isSchemaTypeNullable,
  type IndexedRelation,
  type SubstraitDocument,
} from '@dvt/substrait-analysis';

import { pgQualifiedColumnRef, pgRangeSubselect, type PostgresAstNode } from '../postgresAst.js';
import { postgresOutputType } from '../postgresOutputType.js';
import { renderPostgresAst } from '../renderPostgresAst.js';
import type { DvtPostgresOrderKey } from '../sortFetchPostgresProjection.js';

import { admitSqlSources } from './admission.js';
import { groupedSelect } from './groupedSelect.js';
import type { SqlSource } from './physicalSource.js';
import { producerReadSql, type ProducerSqlBinding } from './producerRead.js';
import { relationSql } from './relations.js';
import { projectSqlResult } from './resultProjection.js';
import { selectAst, unsupported, type SqlInput } from './scope.js';
import { SharedSources } from './sharedSources.js';

export type SubstraitPostgresAstProjection = Readonly<{
  ast: PostgresAstNode;
  orderBy: readonly DvtPostgresOrderKey[] | null;
  projection: Readonly<{
    inputs: readonly SqlSource[];
    resultRelationId: string;
    outputs: readonly Readonly<{
      name: string;
      outputOrdinal: number;
      dataType: string;
      postgresType?: string | null;
      nullable: boolean;
    }>[];
  }>;
}>;

export type SubstraitPostgresProjection = SubstraitPostgresAstProjection &
  Readonly<{ sql: string }>;

function isExternalRead(root: IndexedRelation): boolean {
  if (root.relation.relType.case !== 'read') return false;
  return root.binding.sourceRef == null && root.binding.producerRef == null;
}

/** Bind a server-validated external SELECT to exactly its declared publication fields. */
export function projectExternalProducerAst(
  document: SubstraitDocument,
  ast: PostgresAstNode
): SubstraitPostgresAstProjection {
  const { index, schemas } = deriveSubstraitSchemas(document);
  const root = index.relations.get(index.rootId)!;
  const fields = schemas.get(index.rootId)!;
  const isLeaf = index.relations.size === 1 && isExternalRead(root);
  if (!Object.hasOwn(ast, 'SelectStmt') || !isLeaf)
    return unsupported(
      'An external publication requires a leaf Read signature and a validated SELECT.'
    );
  const names = root.fields
    .filter((field) => field.parentFieldId == null)
    .sort((a, b) => a.outputOrdinal - b.outputOrdinal)
    .map((field) => field.displayName!);
  return {
    ast: selectAst([], [pgRangeSubselect(ast, 'external_model')], {
      targetList: names.map((name) => ({
        ResTarget: { name, val: pgQualifiedColumnRef('external_model', name) },
      })),
    }),
    orderBy: null,
    projection: {
      inputs: [],
      resultRelationId: index.rootId,
      outputs: fields.map((field, outputOrdinal) => ({
        name: names[outputOrdinal]!,
        outputOrdinal,
        dataType: field.type.kind.case!,
        postgresType: postgresOutputType(field.type),
        nullable: isSchemaTypeNullable(field.type),
      })),
    },
  };
}

export async function projectSubstraitToPostgresSql(
  document: SubstraitDocument,
  producers: ReadonlyMap<string, ProducerSqlBinding> = new Map()
): Promise<SubstraitPostgresProjection> {
  const result = projectSubstraitToPostgresAst(document, producers);
  return { ...result, sql: await renderPostgresAst(result.ast) };
}

export function projectSubstraitToPostgresAst(
  document: SubstraitDocument,
  producers: ReadonlyMap<string, ProducerSqlBinding> = new Map(),
  resultMode: 'publication' | 'selected-relation' | 'materialization' = 'publication'
): SubstraitPostgresAstProjection {
  const analysis = deriveSubstraitSchemas(document);
  const sources = admitSqlSources(document, analysis, producers);
  const grouped = groupedSelect(document, analysis, {
    materializing: resultMode === 'materialization',
  });
  if (grouped)
    return projectSqlResult(document, analysis.index.rootId, grouped, sources, resultMode);
  const rendered = new Map<string, SqlInput>();
  const shared = new SharedSources();
  for (const id of analysis.index.postorder) {
    const entry = analysis.index.relations.get(id)!;
    rendered.set(
      id,
      entry.binding.producerRef != null
        ? producerReadSql(entry, producers.get(id)!, analysis.schemas.get(id)!)
        : relationSql({
            plan: document.plan,
            entry,
            inputs: shared.inputs(entry, rendered),
            fields: analysis.schemas.get(id)!,
          })
    );
  }
  const result = projectSqlResult(
    document,
    analysis.index.rootId,
    rendered.get(analysis.index.rootId)!,
    sources,
    resultMode
  );
  return { ...result, ast: shared.wrap(result.ast) };
}
