import { resolveProducerGraph } from '@dvt/substrait-analysis';
import { describe, expect, it } from 'vitest';

import { pgRangeVar, pgString, type PostgresAstNode } from '../src/postgresAst.js';
import { compileModelSqlSource } from '../src/sqlSource/compile.js';

import {
  modelSqlContext,
  rootFields,
  sqlField,
  sqlSelect,
  sqlStar,
  sqlTarget,
} from './modelSqlSource.fixture.js';

function cte(
  name: string,
  ctequery: PostgresAstNode,
  columns: readonly string[] = []
): PostgresAstNode {
  return {
    CommonTableExpr: {
      ctename: name,
      ctematerialized: 'CTEMaterializeDefault',
      ctequery,
      ...(columns.length > 0 ? { aliascolnames: columns.map((name) => pgString(name)) } : {}),
    },
  };
}

describe('Model SQL common table expression source', () => {
  function namedColumns(names: string[]): PostgresAstNode {
    const query = sqlSelect([sqlTarget(sqlField('client_id')), sqlTarget(sqlField('country'))]);
    return sqlSelect([sqlTarget(sqlStar())], [pgRangeVar({ table: 'named' })], {
      withClause: { ctes: [cte('named', query, names)] },
    });
  }

  it('applies a partial column list at the boundary without adding an input', () => {
    const { document } = compileModelSqlSource(namedColumns(['key']), modelSqlContext());
    expect(rootFields(document).map((field) => field.displayName)).toEqual(['key', 'country']);
    expect(document.sidecar.relations.filter(({ sourceRef }) => sourceRef != null)).toHaveLength(1);
  });

  it.each([
    { names: ['too', 'many', 'names'] },
    { names: ['key', 'key'] },
    { names: ['country'] },
    { names: [''] },
  ])('rejects invalid CTE columns $names', ({ names }) => {
    expect(() => compileModelSqlSource(namedColumns(names), modelSqlContext())).toThrow();
  });

  it('authorizes only the physical fields and denies a forged external binding on a local row', () => {
    const version = sqlSelect([sqlTarget({ A_Const: { ival: { ival: 1 } } })], []);
    const query = sqlSelect(
      [sqlTarget(sqlStar())],
      [pgRangeVar({ table: 'client' }), pgRangeVar({ table: 'versions' })],
      {
        withClause: { ctes: [cte('versions', version, ['revision'])] },
      }
    );
    const { document } = compileModelSqlSource(query, modelSqlContext());
    const sourceRef = document.sidecar.relations.find((r) => r.sourceRef)?.sourceRef!;
    const graph = {
      targetId: 'model',
      documents: new Map([['model', document]]),
      edges: [{ sourceId: 'physical', targetId: 'model' }],
      sources: new Map([['physical', sourceRef]]),
    };
    expect(resolveProducerGraph(graph).get('model')?.connection).toEqual(sourceRef.connectionRef);
    expect(() => resolveProducerGraph({ ...graph, edges: [] })).toThrow(/direct dependency/u);
    expect(() =>
      resolveProducerGraph({
        ...graph,
        sourcePublications: new Map([['physical', new Set(['client_id'])]]),
      })
    ).toThrow(/unpublished/u);
    const id = document.sidecar.fields.find(
      (field) => field.displayName === 'revision'
    )!.relationId;
    const relations = document.sidecar.relations.map((r) =>
      r.relationId === id ? { ...r, sourceRef } : r
    );
    const forged = { ...document, sidecar: { ...document.sidecar, relations } };
    expect(() =>
      resolveProducerGraph({ ...graph, documents: new Map([['model', forged]]) })
    ).toThrow(/literal row/u);
  });

  it('binds successive CTE references and keeps the physical read as its source', () => {
    const projection = [sqlTarget(sqlField('client_id'))];
    const ast = sqlSelect(projection, [pgRangeVar({ table: 'second' })], {
      withClause: {
        ctes: [
          cte('first', sqlSelect(projection)),
          cte('second', sqlSelect(projection, [pgRangeVar({ table: 'first' })])),
        ],
      },
    });
    const { document } = compileModelSqlSource(ast, modelSqlContext());
    expect(rootFields(document)[0]?.displayName).toBe('client_id');
    expect(document.sidecar.relations.filter(({ sourceRef }) => sourceRef != null)).toHaveLength(1);
  });

  it('rejects repeated references without distinct aliases', () => {
    const projection = [sqlTarget(sqlField('client_id'))];
    const ast = sqlSelect(
      projection,
      [pgRangeVar({ table: 'candidate' }), pgRangeVar({ table: 'candidate' })],
      {
        withClause: { ctes: [cte('candidate', sqlSelect(projection))] },
      }
    );
    expect(() => compileModelSqlSource(ast, modelSqlContext())).toThrow(/aliases must be unique/u);
  });
});
