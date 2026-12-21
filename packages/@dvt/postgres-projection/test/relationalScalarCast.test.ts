import { Expression_Cast_FailureBehavior } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { PlanSchema } from '@buf/substrait_substrait.bufbuild_es/substrait/plan_pb.js';
import { create } from '@bufbuild/protobuf';
import { deriveExpressionSchema } from '@dvt/substrait-analysis';
import { describe, expect, it } from 'vitest';

import { pgRangeVar, pgString, pgStringLiteral, type PostgresAstNode } from '../src/postgresAst.js';
import { sourceFieldType } from '../src/postgresInputType.js';
import { pgComparison } from '../src/postgresPredicateAst.js';
import { buildPostgresScalarCast, resolvePostgresScalarCast } from '../src/postgresScalarCast.js';
import { renderPostgresJoinPredicate } from '../src/relationalSql/joinPredicatePreview.js';
import { projectSubstraitToPostgresSql } from '../src/relationalSql/project.js';
import { compileModelSqlSource } from '../src/sqlSource/compile.js';
import { predicateCall } from '../src/sqlSource/predicateExpressions.js';
import { sourceFieldExpression } from '../src/sqlSource/references.js';

import { modelSqlContext, sqlField, sqlSelect, sqlTarget } from './modelSqlSource.fixture.js';

const inputs = [
  [
    {
      name: 'customer_id',
      field: { type: sourceFieldType('i32', false), sourceFieldIds: ['left-id'] },
    },
  ],
  [
    {
      name: 'client_id',
      field: { type: sourceFieldType('string', true), sourceFieldIds: ['right-id'] },
    },
  ],
];

describe('canonical CAST PostgreSQL projection', () => {
  it.each([
    ['integer', 'numeric(12,2)', false],
    ['int8', 'numeric(21,2)', false],
    ['numeric(12,2)', 'numeric(14,3)', false],
    ['numeric(12,2)', 'numeric(11,2)', true],
    ['numeric(12,2)', 'numeric(11,1)', true],
  ] as const)(
    'checks the declared digit capacity from %s to %s',
    (source, target, mayRejectValue) => {
      expect(resolvePostgresScalarCast(source, target)).toMatchObject({
        sqlType: target,
        mayRejectValue,
      });
    }
  );

  it.each([
    ['integer', 'numeric(11,2)'],
    ['bigint', 'numeric(20,2)'],
    ['numeric(10,2)', 'numeric(10,2)'],
    ['integer', 'numeric'],
    ['numeric(12,2)', 'bigint'],
  ])('refuses unsupported or identical %s to %s', (source, target) => {
    expect(resolvePostgresScalarCast(source, target)).toBeNull();
  });

  it.each([
    { source: 'integer', target: 'text', side: 0, mayRejectValue: false },
    { source: 'text', target: 'integer', side: 1, mayRejectValue: true },
  ])('projects $source to $target with exact lineage and failure behaviour', async (scenario) => {
    const plan = create(PlanSchema);
    const cast = resolvePostgresScalarCast(scenario.source, scenario.target)!;
    expect(cast.mayRejectValue).toBe(scenario.mayRejectValue);
    const operands = [0, 1].map(sourceFieldExpression);
    const expression = buildPostgresScalarCast(operands[scenario.side]!, cast.type);
    operands[scenario.side] = expression;
    const predicate = predicateCall(plan, 'equal', operands);
    const schema = deriveExpressionSchema(
      expression,
      inputs.flatMap((side) => side.map(({ field }) => field))
    );
    expect(schema.sourceFieldIds).toEqual(inputs[scenario.side]![0]!.field.sourceFieldIds);
    expect(schema.type).toEqual(cast.type);
    const sql = await renderPostgresJoinPredicate(plan, predicate, inputs);
    expect(sql).toContain('"L".customer_id');
    expect(sql).toContain('"R".client_id');
    expect(sql).toMatch(new RegExp(`::${scenario.target}|AS ${scenario.target}`, 'i'));
    if (expression.rexType.case !== 'cast') throw new Error('Expected Cast.');
    expression.rexType.value.failureBehavior = Expression_Cast_FailureBehavior.RETURN_NULL;
    await expect(async () => renderPostgresJoinPredicate(plan, predicate, inputs)).rejects.toThrow(
      /profile/
    );
  });

  it('compiles a builtin SQL CAST and projects the same supported operation', async () => {
    const field = sqlField('client_id');
    const comparison = (typeName: string): PostgresAstNode =>
      pgComparison(
        '=',
        {
          TypeCast: {
            arg: field,
            typeName: { names: [pgString('pg_catalog'), pgString(typeName)] },
          },
        },
        pgStringLiteral('1')
      );
    // Text to integer compiles as Cast; the mismatched comparison remains inadmissible.
    const statement = (whereClause: PostgresAstNode): PostgresAstNode =>
      sqlSelect([sqlTarget(field)], undefined, { whereClause });
    expect(() => compileModelSqlSource(statement(comparison('int4')), modelSqlContext())).toThrow(
      /same admitted native type/
    );
    const intField = sqlField('order_id');
    const ast = {
      TypeCast: { arg: intField, typeName: { names: [pgString('pg_catalog'), pgString('text')] } },
    };
    const context = modelSqlContext();
    const select = sqlSelect([sqlTarget(intField)], [pgRangeVar({ table: 'orders' })], {
      whereClause: pgComparison('=', ast, pgStringLiteral('1')),
    });
    expect(
      (await projectSubstraitToPostgresSql(compileModelSqlSource(select, context).document)).sql
    ).toMatch(/::text|AS text/i);
    expect(() => compileModelSqlSource(statement(comparison('date')), context)).toThrow(/outside/);
  });
});
