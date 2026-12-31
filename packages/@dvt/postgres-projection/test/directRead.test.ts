/** Exercise the direct-read boundary on real compiled documents and operation selections. */
import { selectDvtSubstraitRelation, type SubstraitDocument } from '@dvt/substrait-analysis';
import { describe, expect, it } from 'vitest';

import { projectModelSqlSource, projectSubstraitToPostgresSql } from '../src/index.js';
import { pgRangeSubselect, pgQualifiedColumnRef } from '../src/postgresAst.js';
import { pgNullTest } from '../src/postgresPredicateAst.js';
import { projectSubstraitToPostgresAst } from '../src/relationalSql/project.js';
import { renderPostgresAst } from '../src/renderPostgresAst.js';
import { compileModelSqlSource } from '../src/sqlSource/compile.js';

import {
  firstRead,
  modelSqlContext,
  sqlField,
  sqlSelect,
  sqlStar,
  sqlTarget,
} from './modelSqlSource.fixture.js';

const context = modelSqlContext();
const all = sqlSelect([sqlTarget(sqlStar())]);
function compile(statement = all): SubstraitDocument {
  return compileModelSqlSource(statement, context).document;
}
function compact(sql: string): string {
  return sql.replace(/\s+/g, ' ').trim();
}

describe('PostgreSQL direct source output', () => {
  it('emits the named Read itself and its identity Project without private result slots', async () => {
    const model = compile();
    const read = firstRead(model);
    const selected = selectDvtSubstraitRelation(model, read.binding.relationId);
    for (const document of [selected, model]) {
      const before = globalThis.structuredClone(document);
      const result = await projectSubstraitToPostgresSql(document);
      expect(compact(result.sql)).toBe('SELECT client_id, country FROM public.client');
      expect(result.projection.inputs[0]?.sourceRef).toEqual(read.binding.sourceRef);
      expect(result.projection.outputs.map((f) => [f.name, f.nullable])).toEqual([
        ['client_id', false],
        ['country', true],
      ]);
      expect(result.orderBy).toBeNull();
      expect(document).toEqual(before);
    }
  });

  it('keeps only necessary aliases through permutations and repeated references', async () => {
    const model = compile(
      sqlSelect([
        sqlTarget(sqlField('country'), 'market'),
        sqlTarget(sqlField('client_id')),
        sqlTarget(sqlField('country'), 'origin'),
      ])
    );
    const result = await projectSubstraitToPostgresSql(model);
    expect(compact(result.sql)).toBe(
      'SELECT country AS market, client_id, country AS origin FROM public.client'
    );
    expect(result.projection.inputs[0]?.columns).toHaveLength(2);
    const published = projectSubstraitToPostgresAst(model, new Map(), 'materialization');
    expect(compact(await renderPostgresAst(published.ast))).toBe(
      'SELECT country::text AS market, client_id::text AS client_id, country::text AS origin FROM public.client'
    );
  });

  it('composes direct aliases by position and retains the logical input namespace on reopen', async () => {
    const inner = sqlSelect([
      sqlTarget(sqlField('country'), 'client_id'),
      sqlTarget(sqlField('client_id'), 'country'),
    ]);
    const outer = sqlSelect(
      [sqlTarget(pgQualifiedColumnRef('q', 'client_id'), 'region')],
      [pgRangeSubselect(inner, 'q')]
    );
    const model = compile(outer);
    const result = await projectSubstraitToPostgresSql(model);
    expect(compact(result.sql)).toBe('SELECT country AS region FROM public.client');
    expect(result.projection.inputs[0]?.columns).toHaveLength(2);
    const input = {
      ...context.inputs[0]!,
      retainedRead: firstRead(model),
      sqlName: 'visible_clients',
    };
    const editable = await projectModelSqlSource(model, [input]);
    expect(compact(editable)).toBe('SELECT visible_clients.country AS region FROM visible_clients');
    await expect(
      projectModelSqlSource(model, [{ ...input, columns: input.columns.slice(0, 1) }])
    ).rejects.toThrow(/unpublished/);
  });

  it('does not discard a filter or accept a stale direct Read', async () => {
    const filtered = compile(
      sqlSelect([sqlTarget(sqlStar())], undefined, {
        whereClause: pgNullTest(sqlField('country'), false),
      })
    );
    const { sql } = await projectSubstraitToPostgresSql(filtered);
    expect(sql).toMatch(/WHERE/i);
    const model = compile();
    const root = model.plan.relations[0]!.relType;
    if (root.case !== 'root') throw new Error('Expected root.');
    root.value.names[0] = 'stale';
    await expect(projectSubstraitToPostgresSql(model)).rejects.toThrow();
  });
});
