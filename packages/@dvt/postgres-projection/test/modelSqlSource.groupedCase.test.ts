/** Bound grouped CASE expressions reuse the exact key and measure at the grouped scope. */
import { deriveSubstraitSchemas } from '@dvt/substrait-analysis';
import { describe, expect, it } from 'vitest';

import {
  pgCountRows,
  pgFunction,
  pgRangeVar,
  pgString,
  pgStringLiteral,
  type PostgresAstNode,
} from '../src/postgresAst.js';
import { pgAnd, pgComparison } from '../src/postgresPredicateAst.js';
import { compileModelSqlSource } from '../src/sqlSource/compile.js';

import {
  firstRead,
  modelSqlContext,
  rootFields,
  sqlField,
  sqlSelect,
  sqlTarget,
} from './modelSqlSource.fixture.js';

const one = { A_Const: { ival: { ival: 1 } } };
const zero = { A_Const: { ival: {} } };
const client = sqlField('client_id');
const order = sqlField('order_id');
const total = pgFunction('sum', order);
const positive = pgComparison('>', pgCountRows(), zero);

function prefix(length = 1): PostgresAstNode {
  return {
    FuncCall: {
      funcname: [pgString('substr')],
      args: [client, one, { A_Const: { ival: { ival: length } } }],
    },
  };
}

function conditional(
  when: PostgresAstNode,
  result: PostgresAstNode,
  fallback?: PostgresAstNode
): PostgresAstNode {
  return {
    CaseExpr: {
      args: [{ CaseWhen: { expr: when, result } }],
      ...(fallback ? { defresult: fallback } : {}),
    },
  };
}

function compile(
  targets: readonly PostgresAstNode[],
  clauses: PostgresAstNode
): ReturnType<typeof compileModelSqlSource>['document'] {
  const input = sqlSelect(targets, [pgRangeVar({ table: 'orders' })], clauses);
  return compileModelSqlSource(input, modelSqlContext()).document;
}

describe('Searched CASE after grouping', () => {
  it('binds an equivalent calculated key and shares SELECT and HAVING measures', () => {
    const predicate = pgAnd([pgComparison('=', prefix(), pgStringLiteral('a')), positive]);
    const doc = compile(
      [
        sqlTarget(conditional(predicate, one, total), 'adjusted'),
        sqlTarget(prefix(), 'segment'),
        sqlTarget(pgFunction('sum', order), 'original'),
      ],
      { groupClause: [prefix()], havingClause: pgComparison('>', pgCountRows(), zero) }
    );
    expect(rootFields(doc).map((f) => f.displayName)).toEqual(['adjusted', 'segment', 'original']);
    const { index, schemas } = deriveSubstraitSchemas(doc);
    const relations = [...index.relations.values()].map(({ relation }) => relation.relType);
    const aggregate = relations.find((r) => r.case === 'aggregate');
    expect(aggregate?.value?.measures).toHaveLength(2);
    const adjusted = schemas.get(index.rootId)![0]!;
    expect(adjusted.type.kind).toMatchObject({
      case: 'decimal',
      value: { precision: 38, scale: 0 },
    });
    expect(
      firstRead(doc)
        .fields.filter((f) => adjusted.sourceFieldIds.includes(f.fieldId))
        .map((f) => f.displayName)
    ).toEqual(['client_id', 'order_id']);
  });

  it('keeps bigint for an implicit NULL and a COUNT result without a grouping key', () => {
    const doc = compile([sqlTarget(conditional(positive, pgCountRows()), 'observations')], {});
    const { index, schemas } = deriveSubstraitSchemas(doc);
    expect(schemas.get(index.rootId)![0]!.type.kind.case).toBe('i64');
  });

  it('keeps typed branches separate when projecting multiple conditionals', () => {
    const doc = compile(
      [
        sqlTarget(conditional(positive, one, zero), 'flag'),
        sqlTarget(conditional(positive, total, zero), 'total'),
      ],
      { groupClause: [client] }
    );
    const { index, schemas } = deriveSubstraitSchemas(doc);
    expect(schemas.get(index.rootId)!.map((f) => f.type.kind.case)).toEqual(['i32', 'decimal']);
  });

  it.each([
    ['unbound predicate', pgComparison('=', order, one), total],
    ['unbound result', positive, order],
    ['different prefix', pgComparison('=', prefix(2), pgStringLiteral('a')), total],
    ['nested aggregate', positive, pgFunction('sum', total)],
    ['text result', positive, pgStringLiteral('unknown')],
  ] as const)('rejects %s without capturing a row field', (_label, when, result) => {
    const target = sqlTarget(conditional(when, result, zero), 'invalid');
    expect(() => compile([target], { groupClause: [prefix()] })).toThrow();
  });
});
