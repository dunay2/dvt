import { Type_Nullability } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { deriveSubstraitSchemas } from '@dvt/substrait-analysis';
import { describe, expect, it } from 'vitest';

import { pgRangeVar, pgString } from '../src/postgresAst.js';
import { compileModelSqlSource } from '../src/sqlSource/compile.js';

import {
  modelSqlContext,
  rootFields,
  sqlField,
  sqlSelect,
  sqlTarget,
} from './modelSqlSource.fixture.js';

const orders = [pgRangeVar({ table: 'orders' })];
const sort = { SortBy: { node: sqlField('order_id') } };
const ranking = {
  FuncCall: {
    funcname: [pgString('row_number')],
    over: {
      frameOptions: 1058,
      partitionClause: [sqlField('client_id')],
      orderClause: [sort],
    },
  },
};

describe('Model SQL window source', () => {
  it('keeps LAG as a nullable window over the typed source field', () => {
    const target = {
      FuncCall: { ...ranking.FuncCall, funcname: [pgString('lag')], args: [sqlField('order_id')] },
    };
    const { document } = compileModelSqlSource(
      sqlSelect([sqlTarget(target, 'previous_id')], orders),
      modelSqlContext()
    );
    const { index } = deriveSubstraitSchemas(document);
    const computed = [...index.relations.values()].flatMap(({ relation }) =>
      relation.relType.case === 'project' ? relation.relType.value.expressions : []
    );
    expect(document.plan.extensions[0]?.mappingType).toMatchObject({
      case: 'extensionFunction',
      value: { name: 'lag' },
    });
    expect(computed).toMatchObject([
      {
        rexType: {
          case: 'windowFunction',
          value: {
            arguments: [{ argType: { case: 'value' } }],
            outputType: {
              kind: { case: 'i64', value: { nullability: Type_Nullability.NULLABLE } },
            },
          },
        },
      },
    ]);
  });

  it.each(['rank', 'dense_rank'])('retains the declared %s function identity', (name) => {
    const target = { FuncCall: { ...ranking.FuncCall, funcname: [pgString(name)] } };
    const ast = sqlSelect([sqlTarget(target, 'position')], orders);
    const { document } = compileModelSqlSource(ast, modelSqlContext());
    expect(document.plan.extensions[0]?.mappingType).toMatchObject({
      case: 'extensionFunction',
      value: { name },
    });
  });

  it('retains the declared ROW_NUMBER partition and hidden sort field in a canonical projection', () => {
    const ast = sqlSelect(
      [sqlTarget(sqlField('client_id')), sqlTarget(ranking, 'position')],
      orders,
      { sortClause: [sort] }
    );
    const { document } = compileModelSqlSource(ast, modelSqlContext());
    const { index } = deriveSubstraitSchemas(document);
    const computed = [...index.relations.values()].flatMap(({ relation }) =>
      relation.relType.case === 'project' ? relation.relType.value.expressions : []
    );
    expect(computed).toMatchObject([
      {
        rexType: {
          case: 'windowFunction',
          value: { partitions: [{}], sorts: [{}], outputType: { kind: { case: 'i64' } } },
        },
      },
    ]);
    expect(rootFields(document).map(({ displayName }) => displayName)).toEqual([
      'client_id',
      'position',
    ]);
  });

  it('reports an unresolved named window', () => {
    const ast = sqlSelect(
      [
        sqlTarget({
          FuncCall: {
            funcname: [pgString('row_number')],
            over: { name: 'missing', frameOptions: 1058 },
          },
        }),
      ],
      orders
    );
    expect(() => compileModelSqlSource(ast, modelSqlContext())).toThrow(/Window missing/u);
  });

  it('does not confuse one quoted identifier with the built-in qualified name', () => {
    const target = {
      FuncCall: { ...ranking.FuncCall, funcname: [pgString('pg_catalog.row_number')] },
    };
    const ast = sqlSelect([sqlTarget(target)], orders);
    expect(() => compileModelSqlSource(ast, modelSqlContext())).toThrow(
      expect.objectContaining({ code: 'unsupported_sql' })
    );
  });
});
