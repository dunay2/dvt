/** Map a rejected bound field or sort call to an unambiguous original AST node. */
import type { ModelSqlDiagnostic } from '@dvt/contracts';

import {
  mapWorksheetAst,
  worksheetAstObject as object,
  worksheetSyntaxIdentity as syntax,
  type WorksheetAstObject as Ast,
} from './worksheetCanvasModelAst.js';
import { collectOrders } from './worksheetOrderHint.js';

type Source = Readonly<{ ast: Ast; sql: string }>;
type Candidate = Readonly<{ start: number; orderBy: { alias?: string } | undefined }>;

function candidates(source: Source, column: boolean) {
  const values: { node: Ast; order?: () => { alias?: string } }[] = [];
  mapWorksheetAst(source.ast, (node) => {
    const field = object(node.ColumnRef);
    if (column && field) values.push({ node: field });
    const select = object(node.SelectStmt);
    if (!column && select)
      collectOrders(select, (call, order) => values.push({ node: call, order }));
    return undefined;
  });
  return values;
}

function utf16Offset(sql: string, node: Ast) {
  if (typeof node.location !== 'number' || node.location < 0) return -1;
  return Buffer.from(sql).subarray(0, node.location).toString().length;
}

function originalCandidate(
  original: Source,
  bound: Source,
  d: ModelSqlDiagnostic
): Candidate | undefined {
  const column = d.code === 'unknown_column';
  const location = Buffer.byteLength(bound.sql.slice(0, d.startOffset));
  const token = candidates(bound, column).find(({ node }) => node.location === location);
  if (!token) return;
  const signature = syntax(token.node);
  const matches = candidates(original, column).filter(({ node }) => syntax(node) === signature);
  if (matches.length !== 1) return;
  const { node, order } = matches[0]!;
  return { start: utf16Offset(original.sql, node), orderBy: order?.() };
}

function sourceSpan(sql: string, { start, orderBy }: Candidate) {
  // Only expand a complete simple token. Keep just the location for more complex calls.
  const pattern = orderBy
    ? /^[\p{L}_][\p{L}\d_$.]*\s*\((?:[^()'"/-]|"[^"]*")*\)/u
    : /^(?:"(?:[^"]|"")*"|[\p{L}_][\p{L}\d_$]*)(?:\s*\.\s*(?:"(?:[^"]|"")*"|[\p{L}_][\p{L}\d_$]*))*/u;
  const length = pattern.exec(sql.slice(start))?.[0].length;
  return length == null
    ? { startOffset: start }
    : { startOffset: start, endOffset: start + length };
}

export function worksheetSourceDiagnostic(
  d: ModelSqlDiagnostic,
  original: Source,
  bound: Source
): ModelSqlDiagnostic {
  const { startOffset, endOffset: _end, ...plain } = d;
  if (startOffset === undefined) return d;
  const fallback = original.sql === bound.sql ? d : plain;
  if (d.code !== 'unknown_column' && d.code !== 'unsupported_sql') return fallback;
  const match = originalCandidate(original, bound, d);
  if (!match || match.start < 0) return fallback;
  const { orderBy } = match;
  return {
    ...plain,
    ...sourceSpan(original.sql, match),
    ...(orderBy ? { orderBy } : {}),
  };
}
