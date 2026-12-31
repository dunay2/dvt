/** A candidate is a second canonical document. It cannot change the first one. */
import {
  DVT_SUBSTRAIT_PROFILE_REF_V1,
  DVT_SUBSTRAIT_SEMANTIC_DOCUMENT_SCHEMA_VERSION,
  decodeDvtSubstraitPlanV1,
  encodeDvtSubstraitPlanV1,
  type DvtSubstraitSemanticDocumentV1,
} from '@dvt/contracts';
import { deriveSubstraitSchemas, type SubstraitDocument } from '@dvt/substrait-analysis';
import { describe, expect, it } from 'vitest';

import { pgQualifiedColumnRef, pgRangeVar, type PostgresAstNode } from '../src/postgresAst.js';
import { postgresJoinVariant } from '../src/postgresJoinVariant.js';
import { pgComparison } from '../src/postgresPredicateAst.js';
import { compileModelSqlSource } from '../src/sqlSource/compile.js';

import {
  modelSqlContext,
  rootFields,
  sqlField,
  sqlSelect,
  sqlTarget,
} from './modelSqlSource.fixture.js';

function encode(document: SubstraitDocument): DvtSubstraitSemanticDocumentV1 {
  const semanticPlan = encodeDvtSubstraitPlanV1(document.plan);
  return {
    schemaVersion: DVT_SUBSTRAIT_SEMANTIC_DOCUMENT_SCHEMA_VERSION,
    profile: DVT_SUBSTRAIT_PROFILE_REF_V1,
    semanticPlan,
    sidecar: { ...document.sidecar, semanticPlanSha256: semanticPlan.sha256 },
  };
}

function join(clauses: PostgresAstNode = {}, op: '=' | '<' = '='): SubstraitDocument {
  const ast = sqlSelect(
    [
      sqlTarget(pgQualifiedColumnRef('o', 'order_id'), 'number'),
      sqlTarget(pgQualifiedColumnRef('c', 'country'), 'market'),
    ],
    [
      {
        JoinExpr: {
          jointype: 'JOIN_LEFT',
          larg: pgRangeVar({ table: 'client', alias: 'c' }),
          rarg: pgRangeVar({ table: 'orders', alias: 'o' }),
          quals: pgComparison(
            op,
            pgQualifiedColumnRef('o', 'client_id'),
            pgQualifiedColumnRef('c', 'client_id')
          ),
        },
      },
    ],
    clauses
  );
  return compileModelSqlSource(ast, modelSqlContext()).document;
}

describe('Preview projection into JOIN or its final sort', () => {
  it.each([false, true])(
    'keeps ordered=%s, output identity, type and provenance across reordering',
    (ordered) => {
      const sorted = { sortClause: [{ SortBy: { node: sqlField('number') } }] };
      const before = join(ordered ? sorted : {});
      const original = encode(before);
      const previous = globalThis.structuredClone(original);
      const candidate = postgresJoinVariant(original)!;
      expect(original).toEqual(previous);
      expect(candidate.keys).toEqual([
        { schema: 'public', table: 'client', column: 'client_id' },
        { schema: 'public', table: 'orders', column: 'client_id' },
      ]);
      const { document } = candidate;
      expect(document.semanticPlan.sha256).not.toEqual(original.semanticPlan.sha256);
      const decoded = { plan: decodeDvtSubstraitPlanV1(document), sidecar: document.sidecar };
      const first = deriveSubstraitSchemas(before);
      const second = deriveSubstraitSchemas(decoded);
      const id = first.index.rootId;
      expect(second.index.rootId).toBe(id);
      expect(second.index.relations.size).toBe(first.index.relations.size - 1);
      expect(second.index.relations.get(id)?.relation.relType.case).toBe(ordered ? 'sort' : 'join');
      expect(second.schemas.get(id)?.map((f) => f.type)).toEqual(
        first.schemas.get(id)?.map((f) => f.type)
      );
      expect(rootFields(decoded).map((f) => f.fieldId)).toEqual(
        rootFields(before).map((f) => f.fieldId)
      );
      expect(
        rootFields(decoded).map((f) => second.index.fields.get(f.sourceFieldId!)?.displayName)
      ).toEqual(['order_id', 'country']);
      expect(postgresJoinVariant(document)).toBeNull();
    }
  );

  it('refuses other predicates, fetch and a plain read', () => {
    const read = compileModelSqlSource(
      sqlSelect([sqlTarget(sqlField('client_id'))]),
      modelSqlContext()
    );
    expect(postgresJoinVariant(encode(join({}, '<')))).toBeNull();
    expect(
      postgresJoinVariant(encode(join({ limitCount: { A_Const: { ival: { ival: 5 } } } })))
    ).toBeNull();
    expect(postgresJoinVariant(encode(read.document))).toBeNull();
  });
  it('rejects a stale document', () => {
    const current = encode(join());
    expect(() =>
      postgresJoinVariant({
        ...current,
        semanticPlan: { ...current.semanticPlan, sha256: '0'.repeat(64) },
      })
    ).toThrow();
  });
});
