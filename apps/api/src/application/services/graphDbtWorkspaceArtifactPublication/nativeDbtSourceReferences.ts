/** Map only authorized PostgreSQL RangeVar leaves to named dbt sources. */
import { sha256HexUtf8 } from '@dvt/crypto';
import { renderPostgresAst } from '@dvt/postgres-projection';

import { CanvasTransformProjectionUnavailableError } from '../../ports/canvasTransformSql.js';
import type { DvtPostgresTransformProjection } from '../dvtPostgresTransformProjection.js';

import type { DbtPhysicalBinding } from './nativeDbtSourceCatalog.js';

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

function key(schema: string, table: string): string {
  return JSON.stringify([schema, table]);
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
  available: readonly DbtPhysicalBinding[]
) {
  const declared = new Map(available.map((alias) => [key(alias.schema, alias.table), alias]));
  const sources = new Map<string, DbtSource>();
  const bindings = new Map<string, Binding>();
  const prefix = 'dvt_source_' + sha256HexUtf8(projection.sql).slice(0, 24) + '_';
  if (projection.sql.includes(prefix)) unsupported();
  for (const { schema, table } of projection.sourceSchemas) {
    const id = key(schema, table);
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function bindLeaf(leaf: unknown, bindings: ReadonlyMap<string, Binding>): void {
  if (!isRecord(leaf)) unsupported();
  const { schemaname, relname, catalogname } = leaf;
  if (catalogname != null) unsupported();
  if (typeof schemaname !== 'string' || typeof relname !== 'string') unsupported();
  const binding = bindings.get(key(schemaname, relname));
  if (!binding) unsupported();
  delete leaf.schemaname;
  leaf.relname = binding.variable;
  binding.reads += 1;
}

function bindRelations(value: unknown, bindings: ReadonlyMap<string, Binding>): void {
  if (Array.isArray(value)) {
    for (const child of value) bindRelations(child, bindings);
    return;
  }
  if (!isRecord(value)) return;
  if ('RangeVar' in value) bindLeaf(value.RangeVar, bindings);
  else for (const child of Object.values(value)) bindRelations(child, bindings);
}

export function requirePlainDbtText(value: string): void {
  if (/\{[{%#]/u.test(value)) unsupported();
}

export async function renderNativeDbtSources(
  name: string,
  projection: DvtPostgresTransformProjection,
  available: readonly DbtPhysicalBinding[] = []
): Promise<{
  sql: string;
  sources: readonly DbtSource[];
}> {
  requirePlainDbtText(projection.sql);
  const { bindings, sources } = bindingsFor(name, projection, available);
  const ast = globalThis.structuredClone(projection.ast);
  bindRelations(ast, bindings);
  let sql = await renderPostgresAst(ast);
  requirePlainDbtText(sql);
  for (const { variable, expression, reads } of bindings.values()) {
    const fragments = sql.split(variable);
    if (reads === 0 || fragments.length !== reads + 1) unsupported();
    sql = fragments.join(expression);
  }
  return { sql, sources };
}
