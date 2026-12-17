import { describe, expect, it } from 'vitest';

import { pgRangeVar, type PostgresAstNode } from '../src/postgresAst.js';
import { compileModelSqlSource } from '../src/sqlSource/compile.js';

import {
  modelSqlContext,
  rootFields,
  sqlField,
  sqlSelect,
  sqlTarget,
} from './modelSqlSource.fixture.js';

function cte(name: string, ctequery: PostgresAstNode): PostgresAstNode {
  return { CommonTableExpr: { ctename: name, ctematerialized: 'CTEMaterializeDefault', ctequery } };
}

describe('Model SQL common table expression source', () => {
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

  it('does not duplicate a CTE referenced more than once', () => {
    const projection = [sqlTarget(sqlField('client_id'))];
    const ast = sqlSelect(
      projection,
      [pgRangeVar({ table: 'candidate' }), pgRangeVar({ table: 'candidate' })],
      {
        withClause: { ctes: [cte('candidate', sqlSelect(projection))] },
      }
    );
    expect(() => compileModelSqlSource(ast, modelSqlContext())).toThrow(
      /single ordinary reference/u
    );
  });
});
