/**
 * Owned concern: execute the admitted PostgreSQL presentation rules once or to a true fixed point.
 * @baseline ADR-0064: neither derived syntax nor its trace changes canonical semantic authority.
 * @decision Share one admission, rule priority and bounded deterministic scheduler.
 * @consequence Unsupported complete candidates remain intact; budget exhaustion fails explicitly.
 * @version 1.0.0
 */
import type { PostgresAstNode } from '../postgresAst.js';

import { admitSqlAst } from './admission.js';
import type { SqlSelect } from './bindings.js';
import {
  compileLogicalSqlResolution,
  compileSqlResolution,
  type LogicalSqlSource,
  type SqlResolution,
  type SqlResolutionInput,
} from './resolution.js';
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
  resolve: () => SqlResolution
): Readonly<{ resolution: SqlResolution; selects: readonly SqlSelect[] }> | SqlDiagnostic {
  try {
    const resolution = resolve();
    return { resolution, selects: admitSqlAst(ast, resolution) };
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

/** Compact an execution projection lowered exclusively from canonical Substrait. */
export function simplifyGeneratedPostgresSqlAst(
  ast: PostgresAstNode,
  evidence: PostgresSqlSimplificationOptions
): PostgresSqlSimplificationResult {
  return simplify(ast, () => compileSqlResolution(evidence, true), maxSteps(evidence));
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
  limit: number
): PostgresSqlSimplificationResult {
  const admitted = prepare(ast, resolve);
  if ('code' in admitted) return { ast, steps: [], retained: admitted };
  const steps: PostgresSqlSimplificationStep[] = [];
  let current = ast;
  let selects = admitted.selects;
  for (;;) {
    const next = rewriteAdmittedSql(selects, admitted.resolution.generated);
    if (next === undefined) return { ast: current, steps };
    if (steps.length === limit) return exhausted(ast, admitted.resolution);
    current = next.ast;
    steps.push({ rule: next.rule, path: sqlPath(next.path) });
    selects = rebind(current, admitted.resolution);
  }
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
      message: 'Generated SQL exceeded the simplification step budget.',
    },
  };
}
