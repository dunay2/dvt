/** Collect physical bindings by logical source before serializing a dbt schema. */
import { OBJECT_FILE_POSTGRES_DBT_STAGING_SCHEMA_ENV } from '@dvt/contracts';
import type {
  DbtModelArtifactProjection,
  DbtModelArtifactSource as Source,
} from './canvasDbtModelArtifactProjection';

type Group = { source: Source; tables: Map<string, Source> };

function sameLocation(a: Source, b: Source): boolean {
  return (
    a.database === b.database &&
    a.schemaName === b.schemaName &&
    a.schemaBinding === b.schemaBinding
  );
}

function safeBinding(source: Source): boolean {
  return [
    source.sourceName,
    source.tableName,
    source.schemaName,
    source.database,
    source.identifier,
  ].every((value) => value === undefined || /^[a-zA-Z0-9_][a-zA-Z0-9_$-]*$/u.test(value));
}

function addTable(group: Group, source: Source): boolean {
  if (!sameLocation(group.source, source)) return false;
  if (group.tables.has(source.tableName)) return false;
  group.tables.set(source.tableName, source);
  return true;
}

function groupSources(models: readonly DbtModelArtifactProjection[]): Map<string, Group> | null {
  const groups = new Map<string, Group>();
  const origins = new Set<string>();
  for (const { source, origin } of models) {
    if (!source || origins.has(origin.nodeId)) continue;
    origins.add(origin.nodeId);
    if (!safeBinding(source)) return null;
    const group = groups.get(source.sourceName) ?? { source, tables: new Map<string, Source>() };
    if (!addTable(group, source)) return null;
    groups.set(source.sourceName, group);
  }
  return groups;
}

function scalar(value: string): string {
  return /^(?:true|false|null|y|n|yes|no|off|on|[0-9].*)$/iu.test(value)
    ? JSON.stringify(value)
    : value;
}

function sourceLines({ source, tables }: Group): string[] {
  const lines = ['  - name: ' + scalar(source.sourceName)];
  if (source.database) lines.push('    database: ' + scalar(source.database));
  const schema =
    source.schemaBinding === 'object-file-postgres-scope'
      ? `"{{ env_var('${OBJECT_FILE_POSTGRES_DBT_STAGING_SCHEMA_ENV}', '${source.schemaName}') }}"`
      : scalar(source.schemaName);
  lines.push('    schema: ' + schema, '    tables:');
  for (const name of [...tables.keys()].sort()) {
    lines.push('      - name: ' + scalar(name));
    const table = tables.get(name)!;
    if (table.identifier) lines.push('        identifier: ' + scalar(table.identifier));
  }
  return lines;
}

export function projectDbtSourceYaml(
  models: readonly DbtModelArtifactProjection[]
): string[] | null {
  const groups = groupSources(models);
  if (!groups) return null;
  if (!groups.size) return [];
  return [
    'sources:',
    ...[...groups.keys()].sort().flatMap((name) => sourceLines(groups.get(name)!)),
    '',
  ];
}
