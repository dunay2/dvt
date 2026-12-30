/** Compose field-only projections by ordinal without crossing a row or type operation. */
import type { IndexedRelation, SubstraitSchemas } from '@dvt/substrait-analysis';

import { pgColumnRef, pgQualifiedColumnRef, pgRangeVar } from '../postgresAst.js';
import { dvtSubstraitExpressionReader } from '../substraitExpressionReader.js';
import { namedTableIdentity } from '../substraitJoinInspectionGuards.js';

import { standardRelationCommon } from './relations.js';
import { emittedColumns } from './relationTargetList.js';
import type { BoundSelect } from './scope.js';
import { sourceFor, type SelectTarget } from './selectSource.js';

function projectNames(
  entry: IndexedRelation,
  input: readonly string[]
): readonly string[] | undefined {
  const variant = entry.relation.relType;
  if (variant.case !== 'project') return;
  const common = standardRelationCommon(variant);
  const added: string[] = [];
  for (const expression of variant.value.expressions) {
    const ordinal = dvtSubstraitExpressionReader.fieldOrdinal(expression);
    if (ordinal == null || input[ordinal] == null) return;
    added.push(input[ordinal]);
  }
  return emittedColumns(added.length === 0 ? input : [...input, ...added], common);
}

function namedRead(entry: IndexedRelation): boolean {
  if (entry.binding.sourceRef == null || entry.binding.producerRef != null) return false;
  return (
    namedTableIdentity(entry.relation) != null &&
    standardRelationCommon(entry.relation.relType)?.emitKind.case !== 'emit'
  );
}

export function directRead(
  { index, schemas }: SubstraitSchemas,
  target: SelectTarget
): BoundSelect | undefined {
  const first = index.relations.get(index.postorder[0]!)!;
  if (!namedRead(first)) return;
  const { names, ...source } = sourceFor(first, target);
  let columns = names;
  for (let i = 1; i < index.postorder.length; i++) {
    const next = projectNames(index.relations.get(index.postorder[i]!)!, columns);
    if (!next?.length) return;
    columns = next;
  }
  const fields = schemas.get(index.rootId)!;
  if (columns.length === 0 || columns.length !== fields.length) return;
  return {
    range: pgRangeVar(source),
    columns:
      'logical' in target
        ? columns.map((name) => pgQualifiedColumnRef(source.table, name))
        : columns.map(pgColumnRef),
    naturalNames: columns,
    fields,
    orderBy: [],
  };
}
