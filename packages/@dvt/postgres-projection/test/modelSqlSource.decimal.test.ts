import {
  TypeSchema,
  Type_Nullability,
} from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { create } from '@bufbuild/protobuf';
import { describe, expect, it } from 'vitest';

import { pgRangeVar, pgString } from '../src/postgresAst.js';
import { resolvePostgresFieldType } from '../src/postgresInputType.js';
import { pgComparison, pgNullTest } from '../src/postgresPredicateAst.js';
import { projectSubstraitToPostgresSql } from '../src/relationalSql/project.js';
import { compileModelSqlSource } from '../src/sqlSource/compile.js';
import type { ModelSqlSourceContext } from '../src/sqlSource/context.js';

import { modelSqlContext, sqlField, sqlSelect, sqlTarget } from './modelSqlSource.fixture.js';

function decimalContext(precision = 12, scale = 2): ModelSqlSourceContext {
  const context = modelSqlContext();
  return {
    ...context,
    inputs: context.inputs.map((input) => ({
      ...input,
      columns: input.columns.map((column) =>
        column.name === 'amount'
          ? {
              ...column,
              type: create(TypeSchema, {
                kind: {
                  case: 'decimal',
                  value: {
                    precision,
                    scale,
                    nullability: Type_Nullability.NULLABLE,
                  },
                },
              }),
            }
          : column
      ),
    })),
  };
}

describe('exact decimal Model SQL fields', () => {
  const amounts = decimalContext(10, 2).inputs.map((input) => ({
    ...input,
    columns: [
      ...input.columns,
      { id: 'budget', name: 'budget', type: resolvePostgresFieldType('numeric(12,2)', false) },
    ],
  }));
  const condition = (left: ReturnType<typeof sqlField>): ReturnType<typeof sqlSelect> =>
    sqlSelect([sqlTarget(sqlField('amount'))], [pgRangeVar({ table: 'orders' })], {
      whereClause: pgComparison('=', left, sqlField('budget')),
    });
  it('rejects products that would lose fractional digits at precision 38', () => {
    const product = {
      A_Expr: {
        kind: 'AEXPR_OP',
        name: [pgString('*')],
        lexpr: sqlField('amount'),
        rexpr: sqlField('amount'),
      },
    };
    const query = sqlSelect([sqlTarget(product, 'total')], [pgRangeVar({ table: 'orders' })]);
    expect(() => compileModelSqlSource(query, decimalContext(20, 5))).toThrow(
      'Arithmetic requires an admitted pair'
    );
  });

  it('requires an explicit cast between distinct decimal declarations', () => {
    expect(() => compileModelSqlSource(condition(sqlField('amount')), { inputs: amounts })).toThrow(
      /same admitted native type/
    );
  });
  it('preserves both modifiers of an explicit decimal comparison cast', async () => {
    const typeName = {
      names: [pgString('numeric')],
      typmods: [12, 2].map((ival) => ({ A_Const: { ival: { ival } } })),
    };
    const cast = { TypeCast: { arg: sqlField('amount'), typeName } };
    const { document } = compileModelSqlSource(condition(cast), { inputs: amounts });
    const { sql } = await projectSubstraitToPostgresSql(document);
    expect(sql).toMatch(/numeric\(12,\s*2\)/i);
  });
  it('projects numeric precision and NULL tests without converting amount to floating point', async () => {
    const { document } = compileModelSqlSource(
      sqlSelect([sqlTarget(sqlField('amount'))], [pgRangeVar({ table: 'orders' })], {
        whereClause: pgNullTest(sqlField('amount'), true),
      }),
      decimalContext()
    );
    const result = await projectSubstraitToPostgresSql(document);
    expect(result.sql).toMatch(/IS NOT NULL/i);
    expect(result.sql).not.toMatch(/double|float|CAST/i);
    expect(result.projection.outputs[0]?.dataType).toBe('decimal');
  });
  it.each([
    [39, 2],
    [12, 13],
    [12, -1],
  ])('rejects decimal outside the exact profile (%s, %s)', (precision, scale) => {
    expect(() =>
      compileModelSqlSource(
        sqlSelect([sqlTarget(sqlField('amount'))], [pgRangeVar({ table: 'orders' })]),
        decimalContext(precision, scale)
      )
    ).toThrow();
  });
  it('compares and sorts exact decimals without floating-point coercion', async () => {
    const { document } = compileModelSqlSource(
      sqlSelect([sqlTarget(sqlField('amount'))], [pgRangeVar({ table: 'orders' })], {
        whereClause: pgComparison('=', sqlField('amount'), sqlField('amount')),
        sortClause: [
          {
            SortBy: {
              node: sqlField('amount'),
              sortby_dir: 'SORTBY_DESC',
              sortby_nulls: 'SORTBY_NULLS_LAST',
            },
          },
        ],
      }),
      decimalContext()
    );
    const { sql } = await projectSubstraitToPostgresSql(document);
    expect(sql).toMatch(/ORDER BY[\s\S]+DESC NULLS LAST/i);
    expect(sql).not.toMatch(/double|float|CAST/i);
  });
});
