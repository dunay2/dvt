import { JoinRel_JoinType } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { deriveSubstraitSchemas } from '@dvt/substrait-analysis';
import { describe, expect, it } from 'vitest';

import { pgQualifiedColumnRef, pgRangeVar, type PostgresAstNode } from '../src/postgresAst.js';
import { pgComparison, pgI32Literal } from '../src/postgresPredicateAst.js';
import { compileModelSqlSource } from '../src/sqlSource/compile.js';

import { modelSqlContext, rootFields, sqlSelect, sqlTarget } from './modelSqlSource.fixture.js';

function antiExists(extra: PostgresAstNode = {}): PostgresAstNode {
  const inner = sqlSelect(
    [sqlTarget(pgI32Literal(1))],
    [pgRangeVar({ table: 'orders', alias: 'earlier' })],
    {
      whereClause: pgComparison(
        '=',
        pgQualifiedColumnRef('earlier', 'client_id'),
        pgQualifiedColumnRef('sale', 'client_id')
      ),
      ...extra,
    }
  );
  const whereClause = {
    BoolExpr: {
      boolop: 'NOT_EXPR',
      args: [{ SubLink: { subLinkType: 'EXISTS_SUBLINK', subselect: inner } }],
    },
  };
  return sqlSelect(
    [sqlTarget(pgQualifiedColumnRef('sale', 'client_id'))],
    [pgRangeVar({ table: 'orders', alias: 'sale' })],
    { whereClause }
  );
}

describe('Model SQL correlated NOT EXISTS', () => {
  it('keeps only the outer fields in a canonical left anti join', () => {
    const { document } = compileModelSqlSource(antiExists(), modelSqlContext());
    const { index } = deriveSubstraitSchemas(document);
    const join = [...index.relations.values()].find(
      ({ relation }) => relation.relType.case === 'join'
    );
    expect(join?.relation.relType).toMatchObject({
      case: 'join',
      value: { type: JoinRel_JoinType.LEFT_ANTI },
    });
    expect(rootFields(document).map(({ displayName }) => displayName)).toEqual(['client_id']);
  });

  it('does not discard a LIMIT from the correlated subquery', () => {
    expect(() =>
      compileModelSqlSource(antiExists({ limitCount: pgI32Literal(0) }), modelSqlContext())
    ).toThrow(expect.objectContaining({ code: 'unsupported_sql' }));
  });
});
