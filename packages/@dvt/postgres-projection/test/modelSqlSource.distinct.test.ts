import { deriveSubstraitSchemas } from '@dvt/substrait-analysis';
import { describe, expect, it } from 'vitest';

import type { PostgresAstNode } from '../src/postgresAst.js';
import { compileModelSqlSource } from '../src/sqlSource/compile.js';

import {
  modelSqlContext,
  rootFields,
  sqlField,
  sqlSelect,
  sqlTarget,
} from './modelSqlSource.fixture.js';

const targets = [sqlTarget(sqlField('country')), sqlTarget(sqlField('client_id'))];
const sortBy = (field: string): PostgresAstNode => ({ SortBy: { node: sqlField(field) } });

describe('Model SQL DISTINCT ON source', () => {
  it('lowers ordered selection to a partitioned row number and removes that internal field', () => {
    const ast = sqlSelect(targets, undefined, {
      distinctClause: [sqlField('country')],
      sortClause: [sortBy('country'), sortBy('client_id')],
    });
    const { document } = compileModelSqlSource(ast, modelSqlContext());
    const { index } = deriveSubstraitSchemas(document);
    expect([...index.relations.values()].map(({ relation }) => relation.relType.case)).toContain(
      'filter'
    );
    expect(rootFields(document).map(({ displayName }) => displayName)).toEqual([
      'country',
      'client_id',
    ]);
  });

  it('rejects DISTINCT ON when ORDER BY begins with a different key', () => {
    const ast = sqlSelect(targets, undefined, {
      distinctClause: [sqlField('country')],
      sortClause: [sortBy('client_id'), sortBy('country')],
    });
    expect(() => compileModelSqlSource(ast, modelSqlContext())).toThrow(
      /at the start of ORDER BY/u
    );
  });
});
