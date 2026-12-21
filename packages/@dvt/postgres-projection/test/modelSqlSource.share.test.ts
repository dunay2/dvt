/** Model SQL preserves the decimal factor and rejects unsafe changes on reopen. */
import {
  Expression_WindowFunction_BoundsType,
  type Expression_ScalarFunction,
  type Expression,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import {
  deriveSubstraitSchemas,
  decimalLiteralText,
  type SubstraitDocument,
} from '@dvt/substrait-analysis';
import { describe, expect, it } from 'vitest';

import { projectSubstraitToPostgresSql, resolveDvtSubstraitColumnFunctions } from '../src/index.js';
import { pgString, type PostgresAstNode } from '../src/postgresAst.js';
import { postgresDecimalType } from '../src/postgresDecimal.js';
import { defaultWindowFrame } from '../src/postgresWindowFrame.js';
import { compileModelSqlSource } from '../src/sqlSource/compile.js';

import { modelSqlContext, sqlField, sqlSelect, sqlTarget } from './modelSqlSource.fixture.js';

const numberNode = (ival: number): PostgresAstNode => ({ A_Const: { ival: { ival } } });
function operator(op: string, lexpr: PostgresAstNode, rexpr: PostgresAstNode): PostgresAstNode {
  return {
    A_Expr: { kind: op === '=' ? 'AEXPR_NULLIF' : 'AEXPR_OP', name: [pgString(op)], lexpr, rexpr },
  };
}

type Settings = Readonly<{
  scale?: number;
  factor?: string;
  guard?: number;
  denominator?: PostgresAstNode;
  precision?: number;
  operator?: string;
}>;
function share(settings: Settings = {}): SubstraitDocument {
  const { scale = 2, factor = '100.0', guard = 0, precision = 38 } = settings;
  const subtotal = sqlField('n');
  const sum = {
    FuncCall: {
      funcname: [pgString('sum')],
      args: [subtotal],
      over: { frameOptions: defaultWindowFrame },
    },
  };
  const denominator = settings.denominator ?? operator('=', sum, numberNode(guard));
  const factorNode = { A_Const: { fval: { fval: factor } } };
  const ratio = operator(
    '/',
    operator(settings.operator ?? '*', factorNode, subtotal),
    denominator
  );
  const round = { FuncCall: { funcname: [pgString('round')], args: [ratio, numberNode(scale)] } };
  const column = { id: 'n', name: 'n', type: postgresDecimalType(precision, 0, true) };
  const input = { ...modelSqlContext().inputs[0]!, columns: [column] };
  return compileModelSqlSource(sqlSelect([sqlTarget(round, 'pct')]), { inputs: [input] }).document;
}

function readRatio(document: SubstraitDocument): Expression_ScalarFunction {
  const { index } = deriveSubstraitSchemas(document);
  const expressions = [...index.relations.values()].flatMap(({ relation }) =>
    relation.relType.case === 'project' ? relation.relType.value.expressions : []
  );
  const call = expressions[0]?.rexType;
  if (call?.case !== 'scalarFunction') throw new Error('Expected the projected share.');
  return call.value;
}
function argument(fn: Expression_ScalarFunction, i: number): Expression['rexType'] {
  const arg = fn.arguments[i]?.argType;
  if (arg?.case !== 'value') throw new Error('Expected a value at ' + i);
  return arg.value.rexType;
}
function guardedTotal(fn: Expression_ScalarFunction): Expression['rexType'] {
  const guard = argument(fn, 2);
  if (guard.case !== 'scalarFunction') throw new Error('Expected NULLIF.');
  return argument(guard.value, 0);
}

type Change = (fn: Expression_ScalarFunction, document: SubstraitDocument) => void;
const mutations: Record<string, Change> = {
  scale: (fn) => {
    fn.outputType = postgresDecimalType(38, 1, true);
  },
  type: (fn) => {
    fn.arguments.pop();
  },
  modifier: (fn) => {
    fn.options.push({
      $typeName: 'substrait.FunctionOption',
      name: 'mode',
      preference: ['truncate'],
    });
  },
  divisor: (fn) => {
    fn.arguments[2] = fn.arguments[1]!;
  },
  factor: (fn) => {
    fn.arguments[0] = fn.arguments[1]!;
  },
  signature: (fn, document) => {
    const declaration = document.plan.extensions.find(
      (d) =>
        d.mappingType.case === 'extensionFunction' &&
        d.mappingType.value.functionAnchor === fn.functionReference
    )?.mappingType;
    if (declaration?.case !== 'extensionFunction') throw new Error('Missing function identity.');
    declaration.value.name = 'round_scaled_ratio:dec_dec_dec';
  },
  provider: (_fn, document) => {
    document.plan.extensionUrns.find((item) => item.urn.endsWith('postgres_numeric_v1'))!.urn =
      'extension:example:other';
  },
  frame: (fn) => {
    const window = guardedTotal(fn);
    if (window.case !== 'windowFunction') throw new Error('Expected SUM window.');
    window.value.upperBound = undefined;
  },
  zero: (fn) => {
    const guard = argument(fn, 2);
    if (guard.case !== 'scalarFunction') throw new Error('Expected NULLIF.');
    const cast = argument(guard.value, 1);
    if (cast.case !== 'cast') throw new Error('Expected integer promotion.');
    const input = cast.value.input!.rexType;
    if (input.case !== 'literal') throw new Error('Expected a constant.');
    input.value.literalType = { case: 'i32', value: 1 };
  },
};
describe('PostgreSQL category shares', () => {
  it.each([0, 2, 38])('retains the source field, nullable result and scale %i', (scale) => {
    const document = share({ scale, factor: '0.00500' });
    const { schemas, index } = deriveSubstraitSchemas(document);
    const output = schemas.get(index.rootId)![0]!;
    expect(output.sourceFieldIds).toHaveLength(1);
    expect(output.type).toEqual(postgresDecimalType(38, scale, true));
    const fn = readRatio(document);
    expect(fn.arguments[3]?.argType).toEqual({
      case: 'type',
      value: postgresDecimalType(38, scale, false),
    });
    expect(guardedTotal(fn)).toMatchObject({
      case: 'windowFunction',
      value: {
        sorts: [],
        boundsType: Expression_WindowFunction_BoundsType.ROWS,
        lowerBound: { kind: { case: 'unbounded' } },
        upperBound: { kind: { case: 'unbounded' } },
      },
    });
  });
  it.each([
    { scale: 39 },
    { scale: -1 },
    { factor: '1e-3' },
    { factor: 'not numeric' },
    { guard: 5 },
    { precision: 20 },
    { operator: '-' },
    { denominator: sqlField('n') },
  ])('refuses another formula %o', (settings) => {
    expect(() => share(settings)).toThrow();
  });
  it('keeps compiler operations out of the column palette', () => {
    const names = resolveDvtSubstraitColumnFunctions({
      provider: 'postgres',
      dataTypes: ['numeric(38,0)', 'numeric(38,0)'],
    }).map((fn) => fn.name);
    expect(names).not.toContain('nullif');
    expect(names).not.toContain('round_scaled_ratio');
  });
  it('retains the trailing zeros of the factor', () => {
    const fn = readRatio(share({ factor: '0.00500' }));
    const first = argument(fn, 0);
    if (first.case !== 'literal' || first.value.literalType.case !== 'decimal')
      throw new Error('Expected a decimal factor.');
    expect(decimalLiteralText(first.value.literalType.value)).toBe('0.00500');
  });
  it.each(Object.entries(mutations))(
    'refuses a changed %s in stored evidence',
    async (_name, mutate) => {
      const document = share();
      mutate(readRatio(document), document);
      await expect(projectSubstraitToPostgresSql(document)).rejects.toThrow();
    }
  );
});
