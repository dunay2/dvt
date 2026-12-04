/** Prove direct SQL source projection produces canonical identity and publication facts. */
import { deriveSubstraitSchemas } from '@dvt/substrait-analysis';
import { describe, expect, it } from 'vitest';

import {
  pgQualifiedColumnRef,
  pgRangeSubselect,
  pgRangeVar,
  pgString,
} from '../src/postgresAst.js';
import { pgComparison, pgNullTest } from '../src/postgresPredicateAst.js';
import { projectModelSqlSource } from '../src/relationalSql/modelSource.js';
import { compileModelSqlSource } from '../src/sqlSource/compile.js';

import {
  modelSqlContext,
  sqlField,
  sqlSelect,
  sqlStar,
  sqlTarget,
} from './modelSqlSource.fixture.js';

describe('Model SQL source projections', () => {
  it('binds aliases to real fields and returns only consumed input additions', () => {
    const result = compileModelSqlSource(
      sqlSelect(
        [sqlTarget(pgQualifiedColumnRef('c', 'country'), 'market')],
        [pgRangeVar({ table: 'client', alias: 'c' })]
      ),
      modelSqlContext()
    );
    const analysis = deriveSubstraitSchemas(result.document);
    expect(result.document.plan.relations[0]?.relType).toMatchObject({
      case: 'root',
      value: { names: ['market'] },
    });
    expect(analysis.schemas.get(analysis.index.rootId)?.[0]?.type.kind.case).toBe('string');
    expect(result.inputAdditions).toEqual([{ nodeId: 'client-node', columnId: 'country' }]);
  });

  it('keeps publication order for stars and explicit order for field selection', () => {
    for (const [targets, names] of [
      [[sqlTarget(sqlStar())], ['client_id', 'country']],
      [
        [sqlTarget(sqlField('country')), sqlTarget(sqlField('client_id'))],
        ['country', 'client_id'],
      ],
    ] as const) {
      const result = compileModelSqlSource(sqlSelect(targets), modelSqlContext());
      expect(result.document.plan.relations[0]?.relType).toMatchObject({ value: { names } });
      expect(deriveSubstraitSchemas(result.document).index.relations.size).toBe(2);
    }
  });
});

describe('Prepared Model SQL', () => {
  const context = modelSqlContext();

  async function prepare(statement: ReturnType<typeof sqlSelect>): Promise<string> {
    const { document } = compileModelSqlSource(statement, context);
    const { index } = deriveSubstraitSchemas(document);
    const reads = [...index.relations.values()].filter(
      (entry) => entry.relation.relType.case === 'read'
    );
    const inputs = reads.map((retainedRead) => {
      const input = context.inputs.find(
        ({ source }) =>
          'sourceRef' in source &&
          source.sourceRef.sourceObjectId === retainedRead.binding.sourceRef?.sourceObjectId
      )!;
      return { ...input, retainedRead };
    });
    const before = globalThis.structuredClone(document);
    const sql = await projectModelSqlSource(document, inputs);
    expect(document).toEqual(before);
    return sql;
  }

  it('projects a logical name and its public output in one SELECT', async () => {
    const sql = await prepare(sqlSelect([sqlTarget(sqlField('country'), 'market')]));
    expect(sql.match(/\bSELECT\b/gi)).toHaveLength(1);
    expect(sql).toMatch(/client\.country AS market/i);
    expect(sql).not.toContain('public.');
  });

  it.each([false, true])('removes direct JOIN wrappers with CAST=%s', async (cast) => {
    const orderId = pgQualifiedColumnRef('o', 'order_id');
    const right = cast
      ? { TypeCast: { arg: orderId, typeName: { names: [pgString('text')] } } }
      : pgQualifiedColumnRef('o', 'client_id');
    const sql = await prepare(
      sqlSelect(
        [
          sqlTarget(pgQualifiedColumnRef('o', 'client_id'), 'order_client'),
          sqlTarget(pgQualifiedColumnRef('c', 'country'), 'market'),
        ],
        [
          {
            JoinExpr: {
              jointype: 'JOIN_INNER',
              larg: pgRangeVar({ table: 'client', alias: 'c' }),
              rarg: pgRangeVar({ table: 'orders', alias: 'o' }),
              quals: pgComparison('=', pgQualifiedColumnRef('c', 'client_id'), right),
            },
          },
        ]
      )
    );
    expect(sql.match(/\bSELECT\b/gi)).toHaveLength(1);
    expect(sql).toMatch(/FROM client AS i0\s+JOIN orders AS i1 ON/i);
    expect(sql).toMatch(/i0\.client_id = i1\./i);
    if (cast) expect(sql).toMatch(/i1\.order_id::text/i);
  });

  it('keeps a filtered LEFT JOIN input on its own side of the join', async () => {
    const orders = sqlSelect(
      [sqlTarget(sqlField('client_id'))],
      [pgRangeVar({ table: 'orders' })],
      { whereClause: pgNullTest(sqlField('amount'), true) }
    );
    const sql = await prepare(
      sqlSelect(
        [sqlTarget(pgQualifiedColumnRef('c', 'country'), 'market')],
        [
          {
            JoinExpr: {
              jointype: 'JOIN_LEFT',
              larg: pgRangeVar({ table: 'client', alias: 'c' }),
              rarg: pgRangeSubselect(orders, 'o'),
              quals: pgComparison(
                '=',
                pgQualifiedColumnRef('c', 'client_id'),
                pgQualifiedColumnRef('o', 'client_id')
              ),
            },
          },
        ]
      )
    );
    expect(sql).toMatch(
      /LEFT JOIN \(\s*SELECT[\s\S]+WHERE[\s\S]+amount IS NOT NULL\s*\) AS i1 ON/i
    );
  });
});
