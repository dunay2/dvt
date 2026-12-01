import {
  TypeSchema,
  Type_Nullability,
} from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { create } from '@bufbuild/protobuf';
import { describe, expect, it } from 'vitest';

import { pgRangeVar } from '../src/postgresAst.js';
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
  it('keeps decimal comparison outside the admitted profile', () => {
    expect(() =>
      compileModelSqlSource(
        sqlSelect([sqlTarget(sqlField('amount'))], [pgRangeVar({ table: 'orders' })], {
          whereClause: pgComparison('=', sqlField('amount'), sqlField('amount')),
        }),
        decimalContext()
      )
    ).toThrow();
  });
});
