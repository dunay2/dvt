/** Map only authorized PostgreSQL RangeVar leaves to named dbt sources. */
import { sha256HexUtf8 } from '@dvt/crypto';
import {
  inspectPostgresModelCtes,
  ModelSqlSourceError,
  renderPostgresAst,
  type PostgresAstNode,
} from '@dvt/postgres-projection';

import { CanvasModelSqlUnavailableError } from '../../ports/canvasModelSql.js';
import { CanvasTransformProjectionUnavailableError } from '../../ports/canvasTransformSql.js';
import type { DvtPostgresTransformProjection } from '../dvtPostgresTransformProjection.js';
import { mapWorksheetAst, worksheetAstObject } from '../worksheetCanvasModelAst.js';

import {
  sourceBindingKey,
  type DbtPhysicalBinding,
  type DbtSourceBindings,
} from './nativeDbtSourceBinding.js';

type DbtSource = {
  name: string;
  schema: string;
  quoting: { schema: true; identifier: true };
  tables: { name: string; identifier: string }[];
};
type Binding = { variable: string; expression: string; reads: number };

function unsupported(): never {
  throw new CanvasTransformProjectionUnavailableError('projection_unsupported');
}

function declareSource(
  sources: Map<string, DbtSource>,
  name: string,
  { schema, table }: Pick<DbtPhysicalBinding, 'schema' | 'table'>
): DbtPhysicalBinding {
  const source: DbtSource = sources.get(schema) ?? {
    name: 'raven_' + name + '_s' + sources.size,
    schema,
    quoting: { schema: true, identifier: true },
    tables: [],
  };
  sources.set(schema, source);
  const logical = /^[a-z_][a-z0-9_]*$/u.test(table)
    ? table
    : 'table_' + sha256HexUtf8(table).slice(0, 20);
  if (source.tables.some((entry) => entry.name === logical)) unsupported();
  source.tables.push({ name: logical, identifier: table });
  return { schema, table, sourceName: source.name, tableName: logical };
}

function bindingsFor(
  name: string,
  projection: DvtPostgresTransformProjection,
  declared: DbtSourceBindings
) {
  const sources = new Map<string, DbtSource>();
  const bindings = new Map<string, Binding>();
  const prefix = 'dvt_source_' + sha256HexUtf8(projection.sql).slice(0, 24) + '_';
  if (projection.sql.includes(prefix)) unsupported();
  for (const { schema, table } of projection.sourceSchemas) {
    const id = sourceBindingKey(schema, table);
    if (bindings.has(id)) continue;
    const alias = declared.get(id) ?? declareSource(sources, name, { schema, table });
    bindings.set(id, {
      variable: prefix + bindings.size + '_leaf',
      expression: `{{ source('${alias.sourceName}', '${alias.tableName}') }}`,
      reads: 0,
    });
  }
  return { bindings, sources: [...sources.values()] };
}

function bindLeaf(value: unknown, bindings: ReadonlyMap<string, Binding>): PostgresAstNode {
  const leaf = worksheetAstObject(value);
  if (!leaf || leaf.catalogname != null) unsupported();
  const { schemaname, relname, ...range } = leaf;
  if (typeof schemaname !== 'string' || typeof relname !== 'string') unsupported();
  const binding = bindings.get(sourceBindingKey(schemaname, relname));
  if (!binding) unsupported();
  binding.reads += 1;
  return { RangeVar: { ...range, relname: binding.variable } };
}

function bindRelations(
  ast: PostgresAstNode,
  bindings: ReadonlyMap<string, Binding>
): PostgresAstNode {
  try {
    const references = inspectPostgresModelCtes(ast);
    const mapped = mapWorksheetAst(ast, (node) => {
      if (references.has(node)) return node;
      return 'RangeVar' in node ? bindLeaf(node.RangeVar, bindings) : undefined;
    });
    return worksheetAstObject(mapped) ?? unsupported();
  } catch (error) {
    if (error instanceof ModelSqlSourceError || error instanceof CanvasModelSqlUnavailableError)
      unsupported();
    throw error;
  }
}

export function requirePlainDbtText(value: string): void {
  if (/\{[{%#]/u.test(value)) unsupported();
}

export async function renderNativeDbtSources(
  name: string,
  projection: DvtPostgresTransformProjection,
  available: DbtSourceBindings = new Map()
): Promise<{
  sql: string;
  sources: readonly DbtSource[];
}> {
  requirePlainDbtText(projection.sql);
  const { bindings, sources } = bindingsFor(name, projection, available);
  const ast = bindRelations(projection.ast, bindings);
  let sql = await renderPostgresAst(ast);
  requirePlainDbtText(sql);
  for (const { variable, expression, reads } of bindings.values()) {
    const fragments = sql.split(variable);
    if (reads === 0 || fragments.length !== reads + 1) unsupported();
    sql = fragments.join(expression);
  }
  return { sql, sources };
}
