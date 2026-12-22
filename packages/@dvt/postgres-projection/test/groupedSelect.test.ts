/** Exercise physical PostgreSQL lowering from the same model compiler as the worksheet. */
import { encodeDvtSubstraitPlanV1 } from '@dvt/contracts';
import { deriveSubstraitSchemas, type SubstraitDocument } from '@dvt/substrait-analysis';
import { describe, expect, it } from 'vitest';

import { projectModelSqlSource, projectSubstraitToPostgresSql } from '../src/index.js';
import {
  pgCountRows,
  pgFunction,
  pgQualifiedColumnRef,
  pgRangeVar,
  type PostgresAstNode,
} from '../src/postgresAst.js';
import { pgComparison } from '../src/postgresPredicateAst.js';
import { sortAst } from '../src/relationalSql/ordering.js';
import { projectSubstraitToPostgresAst } from '../src/relationalSql/project.js';
import { renderPostgresAst } from '../src/renderPostgresAst.js';
import { compileModelSqlSource } from '../src/sqlSource/compile.js';

import { modelSqlContext, sqlSelect, sqlTarget } from './modelSqlSource.fixture.js';

const country = pgQualifiedColumnRef('a', 'country');
const amount = pgQualifiedColumnRef('b', 'order_id');
function grouped(joinType = 'JOIN_INNER', clauses: PostgresAstNode = {}): SubstraitDocument {
  const join = {
    JoinExpr: {
      jointype: joinType,
      larg: pgRangeVar({ table: 'client', alias: 'a' }),
      rarg: pgRangeVar({ table: 'orders', alias: 'b' }),
      quals: pgComparison(
        '=',
        pgQualifiedColumnRef('b', 'client_id'),
        pgQualifiedColumnRef('a', 'client_id')
      ),
    },
  };
  return compileModelSqlSource(
    sqlSelect(
      [
        sqlTarget(country, 'region'),
        sqlTarget(pgCountRows(), 'items'),
        sqlTarget(pgFunction('sum', amount), 'total'),
      ],
      [join],
      {
        groupClause: [country],
        sortClause: [sortAst(country, { direction: 'DESC', nulls: 'LAST' })],
        ...clauses,
      }
    ),
    modelSqlContext()
  ).document;
}

describe('one physical SELECT for a grouped join', () => {
  it('binds only consumed physical columns and retains complete source and output contracts', async () => {
    const document = grouped();
    const before = globalThis.structuredClone(document);
    const result = projectSubstraitToPostgresAst(document, new Map(), 'materialization');
    const sql = await renderPostgresAst(result.ast);
    expect(sql.match(/\bSELECT\b/gi)).toHaveLength(1);
    expect(sql.match(/\bORDER BY\b/gi)).toHaveLength(1);
    expect(sql).toMatch(/\w+\.country::text AS region/i);
    expect(sql).toMatch(/count\(\*\) AS items/i);
    expect(sql).toMatch(/CAST\(sum\(\w+\.order_id\) AS numeric\(38, 0\)\) AS total/i);
    expect(sql).toMatch(/ORDER BY\s+\w+\.country DESC NULLS LAST/i);
    expect(sql).not.toMatch(/\.c\d+\b|\bamount\b|\bnumeric\(19,/);
    expect(result.projection.inputs.map((input) => input.columns.length)).toEqual([2, 3]);
    expect(result.projection.outputs.map((f) => f.postgresType)).toEqual([
      'text',
      'bigint',
      'numeric(38,0)',
    ]);
    expect(result.projection.resultRelationId).toBe(deriveSubstraitSchemas(document).index.rootId);
    expect(result.orderBy).toEqual([{ name: 'region', direction: 'DESC', nulls: 'LAST' }]);
    expect(document).toEqual(before);
  });

  it('retains the checked numeric result without constraining the outer query typmod', async () => {
    const { sql } = await projectSubstraitToPostgresSql(grouped());
    expect(sql.match(/\bSELECT\b/gi)).toHaveLength(1);
    expect(sql).toMatch(
      /CAST\(CAST\(sum\(\w+\.order_id\) AS numeric\(38, 0\)\) AS numeric\) AS total/i
    );
  });

  it('keeps the existing boundary for an outer join', async () => {
    const { sql } = await projectSubstraitToPostgresSql(grouped('JOIN_LEFT'));
    expect(sql).toMatch(/LEFT JOIN \( SELECT/i);
  });

  it('uses only logical publications in the editor and rejects an unavailable measure', async () => {
    const document = grouped();
    const { index } = deriveSubstraitSchemas(document);
    const reads = [...index.relations.values()].filter((entry) => entry.binding.sourceRef != null);
    const inputs = modelSqlContext().inputs.map((input, i) => ({
      ...input,
      retainedRead: reads.find(
        (read) =>
          read.relation.relType.case === 'read' && read.binding.displayName === ['a', 'b'][i]
      )!,
      sqlName: 'visible_' + i,
    }));
    const sql = await projectModelSqlSource(document, inputs);
    expect(sql.match(/\bSELECT\b/gi)).toHaveLength(1);
    expect(sql).toContain('FROM visible_0 AS a');
    expect(sql).toContain('JOIN visible_1 AS b');
    expect(sql).not.toContain('public.');
    const denied = inputs.map((input) => ({
      ...input,
      columns: input.columns.filter((field) => field.name !== 'order_id'),
    }));
    await expect(projectModelSqlSource(document, denied)).rejects.toThrow(/unpublished/);
  });

  it('uses distinct qualifiers for repeated or missing labels', async () => {
    const document = grouped();
    const { index } = deriveSubstraitSchemas(document);
    for (const entry of index.relations.values()) {
      if (entry.binding.sourceRef) entry.binding.displayName = 'same';
    }
    const { sql } = await projectSubstraitToPostgresSql(document);
    expect(sql).toContain('ON r.client_id = l.client_id');
    expect(sql).toContain('sum(r.order_id)');
  });

  it('preserves a row limit as a separate boundary', async () => {
    const { sql } = await projectSubstraitToPostgresSql(
      grouped('JOIN_INNER', {
        limitOption: 'LIMIT_OPTION_COUNT',
        limitCount: { A_Const: { ival: { ival: 1 } } },
      })
    );
    expect(sql.match(/\bSELECT\b/gi)?.length).toBeGreaterThan(1);
    expect(sql).toContain('LIMIT');
  });

  it('requires a current document even for an admissible shape', async () => {
    const document = grouped();
    const prior = encodeDvtSubstraitPlanV1(document.plan).sha256;
    const root = document.plan.relations[0]!.relType;
    if (root.case !== 'root') throw new Error('Expected root');
    root.value.names[0] = 'replaced';
    expect(document.sidecar.semanticPlanSha256).toBe(prior);
    await expect(projectSubstraitToPostgresSql(document)).rejects.toThrow();
  });
});
