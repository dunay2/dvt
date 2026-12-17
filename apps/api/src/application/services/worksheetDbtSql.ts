/** Preserve literal dbt calls only where PostgreSQL expects an input relation. */
import type { DbtProjectGraphProjection } from '@dvt/contracts';

import { matchesDbtReference, type DbtLiteralReference } from '../../domain/dbtReference.js';

import { parsePostgresTransformSqlStructure } from './postgresTransformSqlPolicy.js';
import { readWorksheetDbtStatement } from './worksheetDbtRelations.js';

type LiteralReader = (expression: string) => DbtLiteralReference | null;
type Resource = Pick<
  DbtProjectGraphProjection['nodes'][number],
  'resourceType' | 'name' | 'packageName' | 'sourceName'
>;
export type PreparedWorksheetDbtSql = Readonly<{
  content: string;
  references: readonly DbtLiteralReference[];
}>;
const marker = 'raven_dbt_input_';
const literalName = /^[a-zA-Z0-9_][a-zA-Z0-9_-]*$/u;

function safeNames(ref: DbtLiteralReference): boolean {
  const owner = ref.kind === 'source' ? ref.sourceName : ref.packageName;
  return literalName.test(ref.name) && (owner === undefined || literalName.test(owner));
}

export function referencesResolve(
  refs: readonly DbtLiteralReference[],
  nodes: readonly Resource[],
  target: Pick<Resource, 'name' | 'packageName'>
): boolean {
  return refs.every((ref) => {
    const matches = nodes.filter((node) => matchesDbtReference(ref, node));
    const [node] = matches;
    if (matches.length !== 1 || !node) return false;
    if (ref.kind === 'source') return true;
    return node.packageName !== target.packageName || node.name !== target.name;
  });
}

function maskRelations(
  sql: string,
  read: LiteralReader
): { calls: Map<string, string>; references: DbtLiteralReference[]; text: string } {
  const calls = new Map<string, string>();
  const references: DbtLiteralReference[] = [];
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
  const statement = await readWorksheetDbtStatement(text, calls);
  if (!statement) return null;
  const content =
    statement.replace(/raven_dbt_input_\d+/gu, (key) => calls.get(key)!).trimEnd() + '\n';
  return { content, references };
}
