/** Compile a bounded source SELECT into one pinned canonical document; perform no I/O. */
import {
  PlanRelSchema,
  PlanSchema,
} from '@buf/substrait_substrait.bufbuild_es/substrait/plan_pb.js';
import { create, toBinary } from '@bufbuild/protobuf';
import {
  DVT_SUBSTRAIT_AUTHORING_SIDECAR_SCHEMA_VERSION,
  type ModelSqlInputAddition,
} from '@dvt/contracts';
import { sha256Hex } from '@dvt/crypto';
import {
  deriveSubstraitSchemas,
  isExternalReadRelation,
  type SubstraitDocument,
} from '@dvt/substrait-analysis';

import type { PostgresAstNode } from '../postgresAst.js';

import { computeSourceTargets } from './computedTargets.js';
import {
  createSqlCompilationState,
  sourceBudget,
  sourceError,
  sqlList,
  sqlObject,
  type ModelSqlSourceContext,
  type SqlCompilationState,
  type SqlScope,
} from './context.js';
import { inspectPostgresModelCtes } from './cteScope.js';
import { filterDistinctOn } from './distinctOn.js';
import { bindGroupedTargets } from './groupedTargets.js';
import { preserveSqlOutputIdentity } from './identity.js';
import { compileLiteralRow } from './literalRow.js';
import { fetchSqlSource, orderSqlSource } from './ordering.js';
import { combineSqlSources, sourceFromSyntax } from './relations.js';
import { prepareRetainedSourceAuthority } from './retainedReadAuthority.js';
import { bindScalarTargets } from './scalarTargets.js';
import { projectSourceTargets, selectSourceTargets } from './selection.js';
import { compileSourceSet } from './setOperations.js';
import { applySourceWhere } from './sourceWhere.js';

const selectFields = new Set([
  'distinctClause',
  'intoClause',
  'targetList',
  'fromClause',
  'whereClause',
  'groupClause',
  'groupDistinct',
  'havingClause',
  'windowClause',
  'valuesLists',
  'sortClause',
  'limitOffset',
  'limitCount',
  'limitOption',
  'lockingClause',
  'withClause',
  'op',
  'all',
  'larg',
  'rarg',
]);
function admitSelectClauses(select: PostgresAstNode): void {
  const rejected = [
    Object.keys(select).some((key) => !selectFields.has(key)),
    ['valuesLists', 'lockingClause'].some((key) => sqlList(select[key]).length > 0),
    ['intoClause', 'withClause', 'larg', 'rarg'].some((key) => select[key] != null),
  ];
  if (rejected.some(Boolean))
    sourceError(
      'unsupported_sql',
      'SELECT contains a construct outside the admitted Model source profile.',
      select
    );
}

function admitSelectModifiers(select: PostgresAstNode): void {
  const rejected = [
    select['groupDistinct'] === true,
    ![undefined, 'LIMIT_OPTION_DEFAULT', 'LIMIT_OPTION_COUNT'].includes(
      select['limitOption'] as string | undefined
    ),
  ];
  if (rejected.some(Boolean))
    sourceError(
      'unsupported_sql',
      'SELECT contains a construct outside the admitted Model source profile.',
      select
    );
}

function admitSelect(node: PostgresAstNode): PostgresAstNode {
  if (Object.keys(node).length !== 1 || node['SelectStmt'] == null)
    return sourceError('unsupported_sql', 'Exactly one SELECT source is required.', node);
  const { withClause: _with, ...select } = sqlObject(node['SelectStmt']);
  admitSelectModifiers(select);
  return select;
}
function compileSelect(
  state: SqlCompilationState,
  node: PostgresAstNode,
  depth: number,
  outputNames?: readonly string[]
): SqlScope {
  sourceBudget(state);
  if (depth > 64)
    return sourceError('unsupported_sql', 'SELECT nesting exceeds the source profile.', node);
  const select = admitSelect(node);
  // A local ORDER BY must resolve against this SELECT before applying outer names.
  const projectedNames = sqlList(select['sortClause']).length === 0 ? outputNames : undefined;
  if (select['op'] != null && select['op'] !== 'SETOP_NONE') {
    return compileSourceSet(state, select, (operand, names) =>
      compileSelect(state, operand, depth + 1, names ?? projectedNames)
    );
  }
  admitSelectClauses(select);
  if (select['all'] === true)
    return sourceError('unsupported_sql', 'Unexpected ALL on SELECT.', select);
  const sources = sqlList(select['fromClause']);
  if (sources.length === 0) return compileLiteralRow(state, select, projectedNames);
  const from = (value: unknown): SqlScope =>
    sourceFromSyntax(
      state,
      sqlObject(value),
      (query, nested, columns) => compileSelect(state, query, nested, columns),
      depth + 1
    );
  let scope = sources.map(from).reduce((left, right) => combineSqlSources(state, left, right));
  if (select['whereClause'] != null) {
    scope = applySourceWhere(state, scope, sqlObject(select['whereClause']), from);
  }
  const prepared = bindScalarTargets(
    state,
    select,
    (remaining) => prepareTargets(state, scope, remaining),
    (subquery) => compileSelect(state, subquery, depth + 1)
  );
  const selected = selectSourceTargets(state, prepared.scope, select['targetList'], {
    computed: prepared.computed,
    outputNames: projectedNames,
  });
  scope = filterDistinctOn(state, prepared.scope, selected, select);
  scope = orderSqlSource(state, scope, selected, select['sortClause']);
  scope = projectSourceTargets(state, scope, selected);
  return fetchSqlSource(state, scope, select['limitOffset'], select['limitCount']);
}
function prepareTargets(
  state: SqlCompilationState,
  scope: SqlScope,
  select: PostgresAstNode
): NonNullable<ReturnType<typeof bindGroupedTargets>> {
  return bindGroupedTargets(state, scope, select) ?? computeSourceTargets(state, scope, select);
}

export function compileModelSqlSource(
  ast: PostgresAstNode,
  context: ModelSqlSourceContext
): Readonly<{
  document: SubstraitDocument;
  inputAdditions: readonly ModelSqlInputAddition[];
}> {
  const state = createSqlCompilationState(context, inspectPostgresModelCtes(ast));
  prepareRetainedSourceAuthority(state);
  const root = compileSelect(state, ast, 0);
  if (state.entries.length > 1 && !state.entries.some(isExternalReadRelation))
    return sourceError(
      'unsupported_sql',
      'Models without an external input require one literal row.',
      ast
    );
  state.plan.relations = [
    create(PlanRelSchema, {
      relType: {
        case: 'root',
        value: {
          input: root.entry.relation,
          names: root.entry.fields.map((field) => field.displayName!),
        },
      },
    }),
    ...state.plan.relations,
  ];
  const document = preserveSqlOutputIdentity(
    {
      plan: state.plan,
      sidecar: {
        schemaVersion: DVT_SUBSTRAIT_AUTHORING_SIDECAR_SCHEMA_VERSION,
        semanticPlanSha256: sha256Hex(toBinary(PlanSchema, state.plan)),
        relations: state.entries.map((entry) => entry.binding),
        fields: state.entries.flatMap((entry) => [...entry.fields]),
      },
    },
    context.currentDocument
  );
  deriveSubstraitSchemas(document);
  return { document, inputAdditions: [...state.consumed.values()] };
}
