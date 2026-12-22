/** A real PostgreSQL rank, including its outer alias and the native null order. */
import { compileModelSqlSource, pgColumnRef, pgRangeVar, pgString } from '@dvt/postgres-projection';
import { deriveSubstraitSchemas, type SubstraitDocument } from '@dvt/substrait-analysis';
import { salesContext } from './canvasAggregateBinding.test-support';

export function rankingModel(name: string, multiple = false) {
  const order = { SortBy: { node: pgColumnRef('net_cents'), sortby_dir: 'SORTBY_DESC' } };
  const target = {
    FuncCall: {
      funcname: [pgString(name)],
      over: {
        frameOptions: 1058,
        partitionClause: [pgColumnRef('linea')],
        orderClause: multiple ? [order, { SortBy: { node: pgColumnRef('familia') } }] : [order],
      },
    },
  };
  const { document } = compileModelSqlSource(
    {
      SelectStmt: {
        targetList: [
          { ResTarget: { val: pgColumnRef('familia') } },
          { ResTarget: { val: target, name: 'puesto' } },
        ],
        fromClause: [pgRangeVar({ table: 'sales' })],
      },
    },
    salesContext()
  );
  return { document, ...windowOf(document) };
}

export function windowOf(document: SubstraitDocument) {
  const { index } = deriveSubstraitSchemas(document);
  for (const entry of index.relations.values()) {
    const project = entry.relation.relType;
    if (project.case !== 'project') continue;
    const fn = project.value.expressions[0]?.rexType;
    if (fn?.case === 'windowFunction')
      return { window: fn.value, relationId: entry.binding.relationId, entry };
  }
  throw new Error('Expected a window operation');
}
