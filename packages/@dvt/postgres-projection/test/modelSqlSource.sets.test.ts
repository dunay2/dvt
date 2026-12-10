import { SetRel_SetOp } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { deriveSubstraitSchemas } from '@dvt/substrait-analysis';
import { describe, expect, it } from 'vitest';

import type { PostgresAstNode } from '../src/postgresAst.js';
import { compileModelSqlSource } from '../src/sqlSource/compile.js';

import { modelSqlContext, sqlField, sqlSelect, sqlTarget } from './modelSqlSource.fixture.js';

function setSelect(
  op: string,
  all: boolean,
  rightColumn = 'country',
  sortClause?: readonly PostgresAstNode[]
): PostgresAstNode {
  return {
    SelectStmt: {
      op,
      all,
      larg: sqlSelect([sqlTarget(sqlField('country'), 'market')])['SelectStmt'],
      rarg: sqlSelect([sqlTarget(sqlField(rightColumn), 'ignored')])['SelectStmt'],
      ...(sortClause == null ? {} : { sortClause }),
    },
  };
}

describe('Model SQL SET source', () => {
  it.each([
    ['SETOP_UNION', true, SetRel_SetOp.UNION_ALL],
    ['SETOP_UNION', false, SetRel_SetOp.UNION_DISTINCT],
    ['SETOP_INTERSECT', false, SetRel_SetOp.INTERSECTION_MULTISET],
    ['SETOP_INTERSECT', true, SetRel_SetOp.INTERSECTION_MULTISET_ALL],
    ['SETOP_EXCEPT', false, SetRel_SetOp.MINUS_PRIMARY],
    ['SETOP_EXCEPT', true, SetRel_SetOp.MINUS_PRIMARY_ALL],
  ] as const)('compiles %s all=%s with both operand identities', (op, all, expected) => {
    const { document } = compileModelSqlSource(setSelect(op, all), modelSqlContext());
    const { index } = deriveSubstraitSchemas(document);
    const set = index.relations.get(index.rootId)!;
    expect(set.relation.relType).toMatchObject({ case: 'set', value: { op: expected } });
    expect(new Set(set.inputs).size).toBe(2);
    expect(set.fields[0]).toMatchObject({
      displayName: 'market',
      operandFieldIds: set.inputs.map((id) => index.relations.get(id)!.fields[0]!.fieldId),
    });
  });

  it('rejects a SET-level ORDER BY name supplied only by the right branch', () => {
    expect(() =>
      compileModelSqlSource(
        setSelect('SETOP_UNION', true, 'country', [{ SortBy: { node: sqlField('ignored') } }]),
        modelSqlContext()
      )
    ).toThrow(expect.objectContaining({ code: 'unknown_column' }));
  });
});
