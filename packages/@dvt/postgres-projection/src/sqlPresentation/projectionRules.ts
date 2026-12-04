import { pgQualifiedColumnRef } from '../postgresAst.js';

import type { SqlInput, SqlSelect } from './bindings.js';
import {
  column,
  conjunction,
  invariant,
  mapReferences,
  projected,
  replaceSqlNode,
  rewriteOwn,
  selectAst,
  targets,
  withWhere,
  type ReferenceMapper,
} from './rewriteSyntax.js';
import type { SqlRewrite } from './rules.js';
import { sqlObject } from './syntax.js';

function soleInput(view: SqlSelect): SqlInput | undefined {
  return view.inputs.length === 1 ? view.inputs[0] : undefined;
}

export function fuseProjection(
  view: SqlSelect,
  preservePredicates: boolean
): SqlRewrite | undefined {
  const input = soleInput(view);
  if (input?.select === undefined) return undefined;
  if (preservePredicates && view.where !== undefined) return undefined;
  const child = input.select;
  const mapper: ReferenceMapper = (reference) => {
    if (reference.input !== input) return invariant('projection reference escaped its sole input');
    return column(projected(input, reference.column));
  };
  const where = preservePredicates
    ? child.where
    : conjunction([
        child.where,
        view.where === undefined ? undefined : mapReferences(view.where, view, mapper),
      ]);
  return {
    ast: selectAst(view, {
      ...withWhere(child.statement, where),
      targetList: targets(view, mapper),
    }),
    rule: 'SQLREAD1.PROJECTION_FUSION',
    path: view.path,
  };
}

export function pruneProjection(view: SqlSelect): SqlRewrite | undefined {
  for (const input of view.inputs) {
    const child = input.select;
    if (child === undefined) continue;
    const used = new Set(
      [...view.references.values()]
        .filter((reference) => reference.input === input)
        .map((reference) => reference.column)
    );
    const retained = child.targets.filter((target) => used.has(target.name));
    if (retained.length === 0) {
      const first = child.targets[0] ?? invariant('admitted subquery has no output');
      retained.push(first);
    }
    if (retained.length === child.targets.length) continue;
    const nested = selectAst(child, {
      ...child.statement,
      targetList: retained.map((target) => ({ ResTarget: target.target })),
    });
    const next = { ...input.node, RangeSubselect: { ...input.range, subquery: nested } };
    return {
      ast: selectAst(view, replaceSqlNode(view.statement, input.path, next)),
      rule: 'SQLREAD1.COLUMN_PRUNING',
      path: [...view.path, 'SelectStmt', ...input.path],
    };
  }
  return undefined;
}

function transparentBase(
  input: SqlInput,
  preservePredicates: boolean
): { child: SqlSelect; base: SqlInput } | undefined {
  const child = input.select;
  if (child === undefined) return undefined;
  if (preservePredicates && child.where !== undefined) return undefined;
  const base = soleInput(child);
  if (base === undefined || base.select !== undefined) return undefined;
  return { child, base };
}

export function unwrapProjection(
  view: SqlSelect,
  preservePredicates: boolean
): SqlRewrite | undefined {
  for (const input of view.inputs) {
    const binding = transparentBase(input, preservePredicates);
    if (binding === undefined) continue;
    const { child, base } = binding;
    const next = { RangeVar: { ...base.range, alias: { aliasname: input.alias } } };
    const mapper: ReferenceMapper = (reference) =>
      reference.input === input
        ? pgQualifiedColumnRef(input.alias, projected(input, reference.column).column)
        : column(reference);
    const replaced = replaceSqlNode(view.statement, input.path, next);
    const own = rewriteOwn(view, replaced, mapper);
    const filter =
      child.where === undefined
        ? undefined
        : mapReferences(child.where, child, (reference) =>
            pgQualifiedColumnRef(input.alias, reference.column)
          );
    const statement = preservePredicates
      ? own
      : withWhere(own, conjunction([sqlObject(own['whereClause']), filter]));
    return {
      ast: selectAst(view, statement),
      rule: 'SQLREAD1.TRANSPARENT_SUBQUERY',
      path: [...view.path, 'SelectStmt', ...input.path],
    };
  }
  return undefined;
}
