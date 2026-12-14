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

function sourceLength(text: string, order: boolean): number {
  // Only expand a complete simple token. Quoted and nested expressions still have an exact start.
  const pattern = order
    ? /^[\p{L}_][\p{L}\d_$.]*\s*\([^()'"/-]*\)/u
    : /^(?:"(?:[^"]|"")*"|[\p{L}_][\p{L}\d_$]*)(?:\s*\.\s*(?:"(?:[^"]|"")*"|[\p{L}_][\p{L}\d_$]*))*/u;
  return pattern.exec(text)?.[0].length ?? 1;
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
  const { start, orderBy } = match;
  return {
    ...plain,
    startOffset: start,
    endOffset: start + sourceLength(original.sql.slice(start), orderBy != null),
    ...(orderBy ? { orderBy } : {}),
  };
}
