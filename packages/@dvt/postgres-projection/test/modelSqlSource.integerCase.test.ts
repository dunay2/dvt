/** The source expression decides whether PostgreSQL selects integer or decimal SUM. */
import type { Type } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { deriveSubstraitSchemas, isSchemaTypeNullable } from '@dvt/substrait-analysis';
import { describe, expect, it } from 'vitest';

import { pgFunction, pgRangeVar, pgString, type PostgresAstNode } from '../src/postgresAst.js';
import { sourceFieldType } from '../src/postgresInputType.js';
import { lowerLiteral } from '../src/relationalSql/literals.js';
import { compileModelSqlSource } from '../src/sqlSource/compile.js';
import { predicateLiteral } from '../src/sqlSource/predicateExpressions.js';

import {
  firstRead,
  modelSqlContext,
  sqlField,
  sqlSelect,
  sqlTarget,
} from './modelSqlSource.fixture.js';

const one = { A_Const: { ival: { ival: 1 } } };
const zero = { A_Const: { ival: {} } };
const sqlNull = { A_Const: { isnull: true } };
const amount = sqlField('amount');
const order = sqlField('order_id');
const condition = { NullTest: { arg: amount, nulltesttype: 'IS_NOT_NULL' } };

function total(
  result: PostgresAstNode,
  fallback?: PostgresAstNode
): Readonly<{ type: Type; names: readonly string[] }> {
  const expr = {
    CaseExpr: {
      args: [{ CaseWhen: { expr: condition, result } }],
      ...(fallback ? { defresult: fallback } : {}),
    },
  };
  const ast = sqlSelect(
    [sqlTarget(pgFunction('sum', expr), 'selected')],
    [pgRangeVar({ table: 'orders' })]
  );
  const { document } = compileModelSqlSource(ast, modelSqlContext());
  const { index, schemas } = deriveSubstraitSchemas(document);
  const output = schemas.get(index.rootId)![0]!;
  const fields = firstRead(document).fields.filter((f) =>
    output.sourceFieldIds.includes(f.fieldId)
  );
  return { type: output.type, names: fields.map((f) => f.displayName!).sort() };
}

function arithmetic(name: string, left: PostgresAstNode, right: PostgresAstNode): PostgresAstNode {
  return { A_Expr: { kind: 'AEXPR_OP', name: [pgString(name)], lexpr: left, rexpr: right } };
}

describe('Checked arithmetic in a SUM branch', () => {
  it.each([
    ['+', order, one],
    ['-', one, order],
    ['*', order, order],
  ] as const)('binds %s at the widest integer width before SUM', (op, left, right) => {
    const { type, names } = total(arithmetic(op, left, right), order);
    expect(type.kind).toMatchObject({ case: 'decimal', value: { precision: 38, scale: 0 } });
    expect(names).toEqual(['amount', 'order_id']);
  });

  it('retains the integer SUM overload for two integer operands', () => {
    expect(total(arithmetic('+', one, one), zero).type.kind.case).toBe('i64');
  });

  it('diagnoses an unsupported arithmetic branch at the operator', () => {
    expect(() => total(arithmetic('/', order, one), order)).toThrow('arithmetic operator');
  });
});

function nullCast(name: string, schema = 'pg_catalog'): PostgresAstNode {
  return { TypeCast: { arg: sqlNull, typeName: { names: [pgString(schema), pgString(name)] } } };
}

describe('Typed NULL in a saved conditional', () => {
  it('reopens a typed NULL without replacing either arm by zero', () => {
    const result = total(nullCast('int4'), sqlNull);
    expect(result.type.kind.case).toBe('i64');
    expect(result.names).toEqual(['amount']);
  });

  it.each([
    nullCast('int4', 'foreign_schema'),
    nullCast('float8'),
    nullCast('numeric'),
    nullCast('numeric(12,2)'),
    nullCast('i32'),
  ])('rejects a foreign, imprecise or internal type %j', (cast) =>
    expect(() => total(cast, one)).toThrow()
  );

  it('projects only a nullable integer with its standard variation', () => {
    const declared = sourceFieldType('i32', true);
    if (declared.kind.case !== 'i32') throw new Error('Expected int4');
    const render = (): PostgresAstNode =>
      lowerLiteral(predicateLiteral({ case: 'null', value: declared }));
    expect(render()).toMatchObject({ TypeCast: { arg: sqlNull } });
    declared.kind.value.typeVariationReference = 1;
    expect(render).toThrow();
    expect(() =>
      lowerLiteral(predicateLiteral({ case: 'null', value: sourceFieldType('i32', false) }))
    ).toThrow();
  });
});

function moneyNull(precision: number, scale: number): PostgresAstNode {
  const typmods = [precision, scale].map((ival) => ({ A_Const: { ival: { ival } } }));
  return {
    TypeCast: {
      arg: sqlNull,
      typeName: { names: [pgString('pg_catalog'), pgString('numeric')], typmods },
    },
  };
}

describe('Exact precision of conditional aggregates', () => {
  it('keeps the most precise fractional arm and enough integer digits', () => {
    const result = total(moneyNull(10, 2), one);
    expect(result.type.kind).toMatchObject({ case: 'decimal', value: { precision: 38, scale: 2 } });
    expect(total(moneyNull(10, 3), moneyNull(16, 2)).type.kind).toMatchObject({
      case: 'decimal',
      value: { precision: 38, scale: 3 },
    });
  });
  it('rejects branches that cannot be aligned losslessly', () => {
    expect(() => total(moneyNull(38, 23), order)).toThrow(/precision/i);
    expect(() => total(moneyNull(38, 3), moneyNull(38, 4))).toThrow(/precision/i);
  });
  it('rejects malformed, ambiguous NULL literals', () => {
    expect(() => total({ A_Const: { isnull: true, ival: { ival: 1 } } }, one)).toThrow(
      /NULL literal/
    );
  });
});

describe('Conditional SUM overload and lineage', () => {
  it.each([
    ['explicit zero', one, zero],
    ['omitted ELSE', one, undefined],
    ['null ELSE', one, sqlNull],
    ['null THEN', sqlNull, zero],
  ] as const)(
    'uses nullable bigint with %s and retains the predicate source',
    (_label, then, otherwise) => {
      const { type, names } = total(then, otherwise);
      expect(type.kind.case).toBe('i64');
      expect(isSchemaTypeNullable(type)).toBe(true);
      expect(names).toEqual(['amount']);
    }
  );

  it.each([
    [order, zero],
    [one, order],
    [sqlNull, order],
  ])('retains the exact wider type and lineage when a bigint arm is present', (then, otherwise) => {
    const { type, names } = total(then, otherwise);
    expect(type.kind).toMatchObject({ case: 'decimal', value: { precision: 38, scale: 0 } });
    expect(isSchemaTypeNullable(type)).toBe(true);
    expect(names).toEqual(['amount', 'order_id']);
  });

  it.each([
    [sqlNull, sqlNull],
    [amount, one],
    [one, sqlField('client_id')],
    [one, { A_Const: { boolval: { boolval: true } } }],
  ])('refuses unresolved or inexact arms before producing a model', (then, otherwise) => {
    expect(() => total(then, otherwise)).toThrow();
  });
});
