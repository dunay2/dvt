/** Only suggest an explicit output alias for one identical ORDER BY aggregate in this SELECT. */
import {
  worksheetAstObject as object,
  worksheetSyntaxIdentity as syntax,
  type WorksheetAstObject as Ast,
} from './worksheetCanvasModelAst.js';

function selectionTargets(select: Ast) {
  if (!Array.isArray(select.targetList)) return [];
  return select.targetList.map((item) => object(object(item)?.ResTarget));
}

function orderHint(select: Ast, call: Ast) {
  const targets = selectionTargets(select);
  const signature = syntax(call);
  const matches = targets.filter((t) => {
    const f = object(t?.val)?.FuncCall;
    return f != null && syntax(f) === signature;
  });
  const alias = matches[0]?.name;
  if (matches.length !== 1) return {};
  if (typeof alias !== 'string') return {};
  if (!uniqueAlias(targets, alias)) return {};
  return { alias };
}

function uniqueAlias(targets: ReturnType<typeof selectionTargets>, alias: string) {
  return targets.filter((t) => t?.name === alias).length === 1;
}
export function collectOrders(
  select: Ast,
  add: (node: Ast, order: () => { alias?: string }) => void
) {
  if (!Array.isArray(select.sortClause)) return;
  for (const entry of select.sortClause) {
    const sort = object(object(entry)?.SortBy);
    const call = object(object(sort?.node)?.FuncCall);
    if (call) add(call, () => orderHint(select, call));
  }
}
