/** Bind physical columns once, retaining the shared predicate, aggregate and output lowerers. */
import { PostgresIdentifierV1Schema } from '@dvt/contracts';
import type { IndexedRelation, SubstraitDocument, SubstraitSchemas } from '@dvt/substrait-analysis';

import { pgQualifiedColumnRef, pgRangeVar } from '../postgresAst.js';

import { groupedSelectLayout, type GroupedSelectLayout } from './groupedSelectLayout.js';
import { groupingSql } from './grouping.js';
import { joinSql } from './joins.js';
import { unsupported, type BoundRange, type SqlInput } from './scope.js';

type GroupedResult = BoundRange & Pick<SqlInput, 'fields' | 'orderBy'>;

function aliasesFor(reads: readonly IndexedRelation[]): readonly string[] {
  const names = reads.map(({ binding }) => binding.displayName);
  if (names[0] === names[1]) return ['l', 'r'];
  const aliases = PostgresIdentifierV1Schema.array().safeParse(names);
  return aliases.success ? aliases.data : ['l', 'r'];
}

export type GroupedSource = Readonly<{ table: string; schema?: string; names: readonly string[] }>;
type Target =
  Readonly<{ materializing: boolean }> | Readonly<{ logical: ReadonlyMap<string, GroupedSource> }>;

function sourceFor(entry: IndexedRelation, target: Target): GroupedSource {
  if ('logical' in target) {
    return (
      target.logical.get(entry.binding.relationId) ?? unsupported('Missing logical grouped input.')
    );
  }
  const read = entry.relation.relType;
  if (read.case !== 'read' || read.value.readType.case !== 'namedTable')
    return unsupported('Expected a physical input.');
  const [schema, table] = read.value.readType.value.names;
  return { schema: schema!, table: table!, names: read.value.baseSchema!.names };
}

function bindRead(entry: IndexedRelation, alias: string, target: Target): BoundRange {
  const { names, ...source } = sourceFor(entry, target);
  return {
    range: pgRangeVar({ ...source, alias }),
    columns: names.map((name) => pgQualifiedColumnRef(alias, name)),
  };
}

function bindJoin(
  { plan }: SubstraitDocument,
  analysis: SubstraitSchemas,
  layout: GroupedSelectLayout,
  target: Target
): BoundRange {
  const { reads } = layout;
  const names = aliasesFor(reads);
  const bindings = reads.map((entry, i) => bindRead(entry, names[i]!, target));
  const fields = reads.flatMap(({ binding }) => analysis.schemas.get(binding.relationId)!);
  const columns = bindings.flatMap((binding) => binding.columns);
  const joined = joinSql(layout.join, bindings, { plan, fields, columns });
  return { range: joined.from[0]!, columns: joined.columns };
}

export function groupedSelect(
  document: SubstraitDocument,
  analysis: SubstraitSchemas,
  target: Target
): GroupedResult | undefined {
  if (document.plan.relations.length !== 1) return;
  const layout = groupedSelectLayout(analysis);
  if (!layout) return;
  const joined = bindJoin(document, analysis, layout, target);
  const editable = 'logical' in target;
  const group = groupingSql(
    layout.aggregate,
    {
      plan: document.plan,
      columns: joined.columns,
      fields: analysis.schemas.get(layout.joinId)!,
      grouped: { materializing: !editable && target.materializing },
      purpose: editable ? 'editable' : undefined,
    },
    joined
  );
  return {
    range: joined.range,
    columns: layout.outputOrdinals.map((ordinal) => group.columns[ordinal]!),
    clauses: group.clauses,
    fields: analysis.schemas.get(analysis.index.rootId)!,
    orderBy: layout.orderBy,
  };
}
