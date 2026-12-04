import { hasName, isBoundedName, nameAt, reject } from './syntax.js';

export type SqlResolutionInput = Readonly<{
  currentDatabase?: string;
  resolvedColumns: readonly Readonly<{
    schema: string;
    table: string;
    columns: readonly string[];
    scalarColumns?: readonly string[];
  }>[];
  scalarSemantics?: 'pg_catalog';
}>;
export type SqlResolution = Readonly<{
  currentDatabase?: string;
  logical?: true;
  generated: boolean;
  sources: ReadonlyMap<string, ReadonlySet<string>>;
  scalarSources: ReadonlyMap<string, ReadonlySet<string>>;
  scalarSemantics: boolean;
}>;
export type LogicalSqlSource = Readonly<{ name: string; columns: readonly string[] }>;

type PhysicalSource = SqlResolutionInput['resolvedColumns'][number];

export function relationKey(schema: string, table: string): string {
  return JSON.stringify([schema, table]);
}

function invalidEvidence(): never {
  return reject('invalid_resolution', []);
}

function assertPhysicalSource(source: PhysicalSource | null): asserts source is PhysicalSource {
  if (source == null) invalidEvidence();
  if (!hasName(source.schema) || !hasName(source.table)) invalidEvidence();
  if (!Array.isArray(source.columns) || source.columns.length === 0) invalidEvidence();
}

function knownColumns(values: readonly string[], remaining: number): ReadonlySet<string> {
  const columns = new Set<string>();
  for (const column of values) {
    if (!isBoundedName(column) || columns.has(column)) invalidEvidence();
    if (columns.size === remaining) reject('resolution_limit', []);
    columns.add(column);
  }
  return columns;
}

function scalarSubset(
  values: readonly string[],
  columns: ReadonlySet<string>
): ReadonlySet<string> {
  if (!Array.isArray(values)) invalidEvidence();
  const subset = new Set<string>();
  for (const column of values) {
    if (!columns.has(column) || subset.has(column)) invalidEvidence();
    subset.add(column);
  }
  return subset;
}

/** Evidence for SQL lowered from the saved plan's authorized logical publications. */
export function compileLogicalSqlResolution(inputs: readonly LogicalSqlSource[]): SqlResolution {
  const sources = new Map<string, ReadonlySet<string>>();
  for (const input of inputs) {
    const name = nameAt(input.name, []);
    const columns = new Set(input.columns);
    if (sources.has(name) || columns.size !== input.columns.length) invalidEvidence();
    sources.set(name, columns);
  }
  return {
    logical: true,
    generated: true,
    sources,
    scalarSources: new Map(),
    scalarSemantics: false,
  };
}

export function compileSqlResolution(
  context?: SqlResolutionInput,
  generated = false
): SqlResolution {
  if (context == null || !Array.isArray(context.resolvedColumns)) reject('missing_resolution', []);
  const evidence = compilePhysicalSources(context.resolvedColumns);
  const scalarSemantics = context.scalarSemantics === 'pg_catalog';
  if (context.scalarSemantics !== undefined && !scalarSemantics) invalidEvidence();
  const currentDatabase =
    context.currentDatabase === undefined ? undefined : nameAt(context.currentDatabase, []);
  return {
    generated,
    ...evidence,
    scalarSemantics,
    ...(currentDatabase === undefined ? {} : { currentDatabase }),
  };
}

function compilePhysicalSources(
  inputs: readonly PhysicalSource[]
): Pick<SqlResolution, 'sources' | 'scalarSources'> {
  const sources = new Map<string, ReadonlySet<string>>();
  const scalarSources = new Map<string, ReadonlySet<string>>();
  let remaining = 10000;
  for (const source of inputs) {
    assertPhysicalSource(source);
    const key = relationKey(source.schema, source.table);
    const columns = knownColumns(source.columns, remaining);
    remaining -= columns.size;
    if (sources.has(key)) invalidEvidence();
    sources.set(key, columns);
    if (source.scalarColumns !== undefined)
      scalarSources.set(key, scalarSubset(source.scalarColumns, columns));
  }
  return { sources, scalarSources };
}
