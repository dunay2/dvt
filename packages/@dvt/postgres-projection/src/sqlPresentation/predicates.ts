import { bindColumn, requireScalar, type SqlScope } from './bindings.js';
import { literal } from './literals.js';
import type { SqlResolution } from './resolution.js';
import {
  arrayAt,
  builtinName,
  childPosition,
  isDefault,
  keys,
  namesAt,
  objectAt,
  payload,
  reject,
  type SqlObject,
  type SqlPath,
  type SqlPosition,
  type SqlSyntaxTraversal,
} from './syntax.js';

const comparisons = new Set(['=', '<>', '!=', '<', '<=', '>', '>=']);
const literalTypes = new Set(['bigint', 'int8', 'float8', 'text', 'boolean', 'bool']);
const generatedCastTypes = new Set(['integer', 'int4']);
const booleanConnectives = new Set(['AND_EXPR', 'OR_EXPR']);
const nullTests = new Set(['IS_NULL', 'IS_NOT_NULL']);

export class SqlPredicateAdmission {
  constructor(
    private readonly resolution: SqlResolution,
    private readonly traversal: SqlSyntaxTraversal,
    private readonly scope: SqlScope
  ) {}

  admit(value: unknown, position: SqlPosition): void {
    this.traversal.visit(value, position, (node) => {
      if (node['A_Expr'] !== undefined) return this.comparison(node, position);
      if (node['BoolExpr'] !== undefined) return this.booleanExpression(node, position);
      if (node['NullTest'] !== undefined) return this.nullTest(node, position);
      const { path } = position;
      keys(node, ['A_Const'], path);
      if (literal(node['A_Const'], path) !== 'boolean')
        reject('unsupported_shape', path, 'Predicate must be Boolean.');
    });
  }

  private requireNativeScalars(path: SqlPath, message: string): void {
    if (!this.resolution.logical && !this.resolution.scalarSemantics)
      reject('missing_resolution', path, message);
  }

  private comparison(node: SqlObject, position: SqlPosition): void {
    const { path } = position;
    const expr = payload(node, 'A_Expr', ['kind', 'name', 'lexpr', 'rexpr', 'location'], path);
    this.requireNativeScalars(path, 'Comparisons require native builtin scalar resolution.');
    const name = builtinName(namesAt(expr['name'], path));
    if (expr['kind'] !== 'AEXPR_OP' || !comparisons.has(name ?? ''))
      reject('unsupported_shape', path, 'Only resolved builtin scalar comparisons are admitted.');
    this.scalar(expr['lexpr'], childPosition(position, 'A_Expr', 'lexpr'));
    this.scalar(expr['rexpr'], childPosition(position, 'A_Expr', 'rexpr'));
  }

  private booleanExpression(node: SqlObject, position: SqlPosition): void {
    const { path } = position;
    const expr = payload(node, 'BoolExpr', ['boolop', 'args', 'location'], path);
    const args = arrayAt(expr['args'], path);
    if (!validBooleanArity(expr['boolop'], args.length))
      reject('unsupported_shape', path, 'Unsupported Boolean syntax.');
    args.forEach((arg, index) =>
      this.admit(arg, childPosition(position, 'BoolExpr', 'args', index))
    );
  }

  private nullTest(node: SqlObject, position: SqlPosition): void {
    const { path } = position;
    const test = payload(node, 'NullTest', ['arg', 'nulltesttype', 'argisrow', 'location'], path);
    const type = test['nulltesttype'];
    const admitted = typeof type === 'string' && nullTests.has(type);
    if (!admitted || !isDefault(test['argisrow'], false))
      reject('unsupported_shape', path, 'Whole-row null tests are not scalar tests.');
    this.scalar(test['arg'], childPosition(position, 'NullTest', 'arg'));
  }

  private scalar(value: unknown, position: SqlPosition): void {
    this.traversal.visit(value, position, (node) => {
      const { path } = position;
      if (node['ColumnRef'] !== undefined)
        return requireScalar(bindColumn(node, this.scope, path), path);
      if (node['A_Const'] !== undefined) return admitLiteral(node, path);
      this.cast(node, position);
    });
  }

  private cast(node: SqlObject, position: SqlPosition): void {
    const { path } = position;
    const cast = payload(node, 'TypeCast', ['arg', 'typeName', 'location'], path);
    this.requireNativeScalars(path, 'Literal casts require native builtin resolution.');
    const type = objectAt(cast['typeName'], path);
    keys(type, ['names', 'typemod', 'location'], path);
    const name = builtinName(namesAt(type['names'], path));
    if (!this.admitsCastType(name ?? '') || !isDefault(type['typemod'], -1))
      reject('unsupported_shape', path, 'Only builtin scalar literal casts are admitted.');
    const operand = childPosition(position, 'TypeCast', 'arg');
    if (this.resolution.generated) return this.scalar(cast['arg'], operand);
    this.traversal.visit(cast['arg'], operand, (node) => admitLiteral(node, path));
  }

  private admitsCastType(name: string): boolean {
    if (literalTypes.has(name)) return true;
    return this.resolution.generated && generatedCastTypes.has(name);
  }
}

function admitLiteral(node: SqlObject, path: SqlPath): void {
  keys(node, ['A_Const'], path);
  literal(node['A_Const'], path);
}

function validBooleanArity(operator: unknown, length: number): boolean {
  if (operator === 'NOT_EXPR') return length === 1;
  if (typeof operator !== 'string') return false;
  return booleanConnectives.has(operator) && length >= 2;
}
