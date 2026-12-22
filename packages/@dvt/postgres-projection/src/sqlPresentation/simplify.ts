/**
 * Owned concern: execute the admitted PostgreSQL presentation rules once or to a true fixed point.
 * @baseline ADR-0064: neither derived syntax nor its trace changes canonical semantic authority.
 * @decision Share one admission, rule priority and bounded deterministic scheduler.
 * @consequence Unsupported complete candidates remain intact; budget exhaustion fails explicitly.
 * @version 1.0.0
 */
import { pgColumnRef, type PostgresAstNode } from '../postgresAst.js';

import { admitSqlAst, isDirectViewProjection } from './admission.js';
import type { SqlSelect } from './bindings.js';
import {
  compileLogicalSqlResolution,
  compileSqlResolution,
  type LogicalSqlSource,
  type SqlResolution,
  type SqlResolutionInput,
} from './resolution.js';
import { mapReferences, selectAst } from './rewriteSyntax.js';
import { rewriteAdmittedSql, type SqlRule } from './rules.js';
import { SqlAdmissionError, sqlPath, type SqlDiagnostic } from './syntax.js';

export type PostgresSqlSimplificationOptions = SqlResolutionInput & Readonly<{ maxSteps?: number }>;
export type PostgresSqlSimplificationStep = Readonly<{ rule: SqlRule; path: string }>;
export type PostgresSqlSimplificationResult = Readonly<{
  ast: PostgresAstNode;
  steps: readonly PostgresSqlSimplificationStep[];
  retained?: SqlDiagnostic;
}>;

function maxSteps(options?: PostgresSqlSimplificationOptions): number {
  const value = options?.maxSteps ?? 256;
  const inRange = value >= 1 && value <= 10000;
  if (!inRange || !Number.isSafeInteger(value)) {
    throw new RangeError('maxSteps must be a positive safe integer no greater than 10000.');
  }
  return value;
}

function prepare(
  ast: PostgresAstNode,
  resolve: () => SqlResolution,
  profile: GeneratedProfile = 'standard'
): Readonly<{ resolution: SqlResolution; selects: readonly SqlSelect[] }> | SqlDiagnostic {
  try {
    const resolution = resolve();
    const selects = admitSqlAst(ast, resolution);
    if (profile === 'view_projection' && !selects.every(isDirectViewProjection)) {
      return { code: 'unsupported_shape', path: '$' };
    }
    return { resolution, selects };
  } catch (error) {
    if (error instanceof SqlAdmissionError) return error.diagnostic;
    throw error;
  }
}

/** Admit the complete candidate, then return at most one immutable syntax rewrite. */
export function rewritePostgresSqlOnce(
  ast: PostgresAstNode,
  options?: PostgresSqlSimplificationOptions
): PostgresSqlSimplificationResult {
  maxSteps(options);
  const admitted = prepare(ast, () => compileSqlResolution(options));
  if ('code' in admitted) return { ast, steps: [], retained: admitted };
  const next = rewriteAdmittedSql(admitted.selects);
  return next === undefined
    ? { ast, steps: [] }
    : { ast: next.ast, steps: [{ rule: next.rule, path: sqlPath(next.path) }] };
}

/** Compile source evidence once and rebind each changed candidate once, not once per rule. */
export function simplifyPostgresSqlAst(
  ast: PostgresAstNode,
  options?: PostgresSqlSimplificationOptions
): PostgresSqlSimplificationResult {
  return simplify(ast, () => compileSqlResolution(options), maxSteps(options));
}

type GeneratedProfile = 'standard' | 'view_projection';

/** Compact an execution projection lowered exclusively from canonical Substrait. */
export function simplifyGeneratedPostgresSqlAst(
  ast: PostgresAstNode,
  evidence: PostgresSqlSimplificationOptions,
  profile: GeneratedProfile = 'standard'
): PostgresSqlSimplificationResult {
  return simplify(ast, () => compileSqlResolution(evidence, true), maxSteps(evidence), profile);
}

/** Accept only the AST generated from a canonical Model, never user-entered SQL. */
export function simplifyLogicalModelSqlAst(
  ast: PostgresAstNode,
  inputs: readonly LogicalSqlSource[]
): PostgresSqlSimplificationResult {
  return simplify(ast, () => compileLogicalSqlResolution(inputs), maxSteps());
}

function simplify(
  ast: PostgresAstNode,
  resolve: () => SqlResolution,
  limit: number,
  profile: GeneratedProfile = 'standard'
): PostgresSqlSimplificationResult {
  const admitted = prepare(ast, resolve, profile);
  if ('code' in admitted) return { ast, steps: [], retained: admitted };
  const steps: PostgresSqlSimplificationStep[] = [];
  let current = ast;
  let selects = admitted.selects;
  for (;;) {
    const next = rewriteAdmittedSql(selects, admitted.resolution.generated);
    if (next === undefined) {
      if (profile === 'view_projection' && steps.length) current = directViewRead(selects);
      return { ast: current, steps };
    }
    if (steps.length === limit) return exhausted(ast, admitted.resolution);
    current = next.ast;
    steps.push({ rule: next.rule, path: sqlPath(next.path) });
    selects = rebind(current, admitted.resolution);
  }
}

/** A single unaliased view needs neither a table prefix nor a repeated output label. */
function directViewRead(selects: readonly SqlSelect[]): PostgresAstNode {
  const view = selects[0]!;
  if (selects.length !== 1) throw new Error('View projection did not reach a direct read.');
  if (view.inputs[0]?.range['alias'] !== undefined) return view.ast;
  const targetList = view.targets.map(({ name, reference, value }) => {
    const val = mapReferences(value, view, ({ column }) => pgColumnRef(column));
    const natural = value['ColumnRef'] !== undefined && name === reference.column;
    return { ResTarget: natural ? { val } : { name, val } };
  });
  return selectAst(view, { ...view.statement, targetList });
}

function rebind(ast: PostgresAstNode, resolution: SqlResolution): readonly SqlSelect[] {
  try {
    return admitSqlAst(ast, resolution);
  } catch (error) {
    throw new Error('SQL presentation rule violated its admitted syntax invariant.', {
      cause: error,
    });
  }
}

function exhausted(
  ast: PostgresAstNode,
  resolution: SqlResolution
): PostgresSqlSimplificationResult {
  if (!resolution.generated)
    throw new RangeError('SQL simplification exceeded maxSteps before reaching a fixed point.');
  return {
    ast,
    steps: [],
    retained: {
      code: 'resolution_limit',
      path: '$',
    },
  };
}
