/** GROUPING must preserve the identity of detail and grand-total rows. */
import { deriveSubstraitSchemas, isSchemaTypeNullable } from '@dvt/substrait-analysis';
import { describe, expect, it } from 'vitest';

import { pgString, type PostgresAstNode } from '../src/postgresAst.js';
import { compileModelSqlSource } from '../src/sqlSource/compile.js';

import {
  modelSqlContext,
  rootFields,
  sqlField,
  sqlSelect,
  sqlTarget,
} from './modelSqlSource.fixture.js';

const key = sqlField('client_id');
const empty = { GroupingSet: { kind: 'GROUPING_SET_EMPTY' } };
const count = { FuncCall: { funcname: [pgString('count')], agg_star: true } };
function grouping(args: readonly PostgresAstNode[]): PostgresAstNode {
  return { GroupingFunc: { args } };
}
function groups(...content: PostgresAstNode[]): PostgresAstNode {
  return { GroupingSet: { kind: 'GROUPING_SET_SETS', content } };
}
function compile(
  clause: PostgresAstNode,
  target = grouping([key])
): ReturnType<typeof compileModelSqlSource>['document'] {
  const targets = [sqlTarget(key), sqlTarget(target, 'grand_total'), sqlTarget(count, 'n')];
  return compileModelSqlSource(
    sqlSelect(targets, undefined, { groupClause: [clause] }),
    modelSqlContext()
  ).document;
}

describe('PostgreSQL grouping sets', () => {
  it('projects the group index before the measure and makes a required detail key nullable', () => {
    const document = compile(groups(empty, key));
    const { index, schemas } = deriveSubstraitSchemas(document);
    const outputs = schemas.get(index.rootId)!;
    expect(rootFields(document).map((field) => field.displayName)).toEqual([
      'client_id',
      'grand_total',
      'n',
    ]);
    expect(outputs.map((field) => field.type.kind.case)).toEqual(['string', 'i32', 'i64']);
    expect(outputs.map((field) => isSchemaTypeNullable(field.type))).toEqual([true, false, false]);
    expect(outputs[1]!.sourceFieldIds).toEqual(outputs[0]!.sourceFieldIds);
    expect(outputs[0]!.sourceFieldIds).toHaveLength(1);
  });

  it.each([
    groups(key, key),
    groups(empty, empty),
    groups(key, empty, empty),
    groups(key),
    { GroupingSet: { kind: 'GROUPING_SET_ROLLUP', content: [key] } },
    { GroupingSet: { kind: 'GROUPING_SET_CUBE', content: [key] } },
  ])('does not partially lower %j', (clause) => {
    expect(() => compile(clause)).toThrow();
  });

  it('rejects an unrelated key, ambiguous grouping and GROUPING in a plain aggregation', () => {
    expect(() => compile(groups(key, empty), grouping([sqlField('country')]))).toThrow();
    expect(() => compile(groups(key, empty), grouping([key, key]))).toThrow();
    expect(() => compile(key)).toThrow();
  });
});
