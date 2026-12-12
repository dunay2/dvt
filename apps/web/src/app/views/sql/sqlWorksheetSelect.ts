import type { SourceObject } from '@dvt/contracts';
import { quoteSqlWorksheetIdentifier } from './sqlWorksheetInsertions';
import type { SqlWorksheetState } from './sqlWorksheetState';
import type { SqlWorksheetConnection } from './sqlWorksheet.types';

export type SqlWorksheetRelation = Readonly<{
  schema: string | null;
  name: string;
  sql: string;
}>;

const identifier = /(?:"(?:[^"]|"")+"|[a-zA-Z_][\w$]*)/u.source;
const standaloneRelation = new RegExp(
  `^(${identifier})(?:[ \\t]*\\.[ \\t]*(${identifier}))?[ \\t]*;?$`,
  'u'
);

function readIdentifier(token: string): string {
  return token.startsWith('"') ? token.slice(1, -1).replaceAll('""', '"') : token.toLowerCase();
}

const singleIdentifier = new RegExp(`^${identifier}$`, 'u');

export function readSqlWorksheetIdentifier(token: string): string | null {
  return singleIdentifier.test(token) ? readIdentifier(token) : null;
}

function fromRelationIdentifiers(
  first: string,
  second: string | undefined
): SqlWorksheetRelation | null {
  if (second === undefined && !first.startsWith('"')) return null;
  const parts = (second === undefined ? [first] : [first, second]).map(readIdentifier);
  const [name, schema = null] = [...parts].reverse();
  if (name === undefined || parts.some((part) => part.trim().length === 0)) return null;
  return { schema, name, sql: parts.map(quoteSqlWorksheetIdentifier).join('.') };
}

export function readSqlWorksheetRelation(sql: string): SqlWorksheetRelation | null {
  if (sql.includes('\u0000')) return null;
  const match = standaloneRelation.exec(sql.trim());
  const first = match?.[1];
  if (first === undefined) return null;
  return fromRelationIdentifiers(first, match?.[2]);
}

export function projectSqlWorksheetSelectHelp(
  { sql, execution }: SqlWorksheetState,
  connection: SqlWorksheetConnection | null
) {
  if (connection === null) return null;
  const relation = readSqlWorksheetRelation(sql);
  if (relation === null) return null;
  const rejected = execution?.status === 'failed' && execution.error.code === 'sql_invalid';
  return { connection, relation, rejected: rejected && execution.sql === sql };
}

export function sqlWorksheetRelationColumns(
  relation: SqlWorksheetRelation,
  database: string,
  objects: readonly Pick<SourceObject, 'locator' | 'columns'>[]
): readonly string[] {
  const identity = [database, relation.schema, relation.name];
  const match = objects.find(({ locator }) => {
    if (locator.kind !== 'relation') return false;
    return [locator.catalog, locator.schema, locator.name].every(
      (part, index) => part === identity[index]
    );
  });
  return match?.columns?.map(({ name }) => name) ?? [];
}

export function filterSqlWorksheetProjections(
  columns: readonly string[],
  query: string
): readonly string[] {
  const search = query
    .trim()
    .replace(/^select(?:\s+|$)/iu, '')
    .toLowerCase();
  const tokens = search.split(/\s+/u);
  const fields = columns.map(quoteSqlWorksheetIdentifier);
  const projections = [
    '*',
    '1',
    ...fields.slice(0, 1),
    'DISTINCT *',
    ...fields.slice(1),
    ...fields.map((field) => `DISTINCT ${field}`),
  ];
  return projections.filter((projection) => {
    const text = projection.toLowerCase();
    return tokens.every((token) => text.includes(token));
  });
}
