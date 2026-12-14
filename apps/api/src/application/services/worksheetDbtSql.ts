/** Preserve literal dbt calls only where PostgreSQL expects an input relation. */
import type { DbtProjectGraphProjection } from '@dvt/contracts';
import type { PostgresAstNode } from '@dvt/postgres-projection';

import { somePostgresAstNode } from './postgresSqlParameters.js';
import {
  parsePostgresSelect,
  parsePostgresTransformSqlStructure,
} from './postgresTransformSqlPolicy.js';

export type WorksheetDbtReference =
  | Readonly<{ kind: 'ref'; name: string; packageName?: string }>
  | Readonly<{ kind: 'source'; name: string; sourceName: string }>;
type LiteralReader = (expression: string) => WorksheetDbtReference | null;
type Resource = Pick<
  DbtProjectGraphProjection['nodes'][number],
  'resourceType' | 'name' | 'packageName' | 'sourceName'
>;
export type PreparedWorksheetDbtSql = Readonly<{
  content: string;
  references: readonly WorksheetDbtReference[];
}>;
const marker = 'raven_dbt_input_';
const literalName = /^[a-zA-Z0-9_][a-zA-Z0-9_-]*$/u;

function safeNames(ref: WorksheetDbtReference): boolean {
  const owner = ref.kind === 'source' ? ref.sourceName : ref.packageName;
  return literalName.test(ref.name) && (owner === undefined || literalName.test(owner));
}

function matchingResource(ref: WorksheetDbtReference, node: Resource): boolean {
  if (ref.name !== node.name) return false;
  if (ref.kind === 'source')
    return node.resourceType === 'source' && node.sourceName === ref.sourceName;
  if (!['model', 'seed', 'snapshot'].includes(node.resourceType)) return false;
  return ref.packageName === undefined || ref.packageName === node.packageName;
}

export function referencesResolve(
  refs: readonly WorksheetDbtReference[],
  nodes: readonly Resource[],
  target: Pick<Resource, 'name' | 'packageName'>
): boolean {
  return refs.every((ref) => {
    const matches = nodes.filter((node) => matchingResource(ref, node));
    const [node] = matches;
    if (matches.length !== 1 || !node) return false;
    if (ref.kind === 'source') return true;
    return node.packageName !== target.packageName || node.name !== target.name;
  });
}

function readRelation(node: object, text: Buffer): string | undefined {
  if (!('RangeVar' in node)) return;
  const relation = node.RangeVar as {
    relname: string;
    location: number;
    schemaname?: string;
    catalogname?: string;
  };
  if (relation.schemaname || relation.catalogname) return;
  const { location, relname } = relation;
  if (!relname.startsWith(marker)) return;
  return text.toString('utf8', location, location + relname.length) === relname
    ? relname
    : undefined;
}

function collectRelations(ast: PostgresAstNode, text: Buffer): Set<string> {
  const names = new Set<string>();
  somePostgresAstNode(ast, (node) => {
    const relation = readRelation(node, text);
    if (relation) names.add(relation);
    return false;
  });
  return names;
}

function maskRelations(
  sql: string,
  read: LiteralReader
): { calls: Map<string, string>; references: WorksheetDbtReference[]; text: string } {
  const calls = new Map<string, string>();
  const references: WorksheetDbtReference[] = [];
  const text = sql.replace(/\{\{([^{}]*)\}\}/gu, (call: string, body: string) => {
    const ref = read(body);
    if (!ref || !safeNames(ref)) return call;
    const key = marker + calls.size;
    calls.set(key, call);
    references.push(ref);
    return key;
  });
  return { text, calls, references };
}

async function plainSelect(sql: string): Promise<PreparedWorksheetDbtSql | null> {
  const parsed = await parsePostgresTransformSqlStructure(sql);
  if (parsed.status !== 'valid') return null;
  return { content: parsed.canonicalSql.trimEnd().replace(/;$/u, '') + '\n', references: [] };
}

export async function prepareWorksheetDbtSql(
  sql: string,
  read: LiteralReader
): Promise<PreparedWorksheetDbtSql | null> {
  if (!/\{[{%#]/u.test(sql)) return plainSelect(sql);
  if (sql.toLowerCase().includes(marker)) return null;
  const { text, calls, references } = maskRelations(sql, read);
  if (!calls.size || /\{[{%#]/u.test(text)) return null;
  const parsed = await parsePostgresSelect(text);
  if (parsed.status !== 'valid') return null;
  const bytes = Buffer.from(text);
  const relations = collectRelations(parsed.ast, bytes);
  if (![...calls.keys()].every((key) => relations.has(key))) return null;
  const end = parsed.byteLength === undefined ? undefined : parsed.byteOffset + parsed.byteLength;
  const statement = bytes.subarray(parsed.byteOffset, end).toString('utf8');
  const content =
    statement.replace(/raven_dbt_input_\d+/gu, (key) => calls.get(key)!).trimEnd() + '\n';
  return { content, references };
}
