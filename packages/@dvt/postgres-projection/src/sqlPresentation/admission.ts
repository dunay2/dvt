/**
 * Owned concern: admit complete SELECT scopes and retain their postorder bindings.
 * @baseline ADR-0064: SQL syntax is derived; canonical/native admission supplies source meaning.
 * @decision Share syntax bounds while composing inputs, outputs and predicate scopes.
 * @consequence Unknown or unsupported syntax cannot be pruned into an apparently valid query.
 * @version 1.0.0
 */
import type { PostgresAstNode } from '../postgresAst.js';

import {
  admitsScalar,
  bindColumn,
  inputScope,
  requireScalar,
  type SqlInput,
  type SqlReferences,
  type SqlScope,
  type SqlSelect,
  type SqlTarget,
} from './bindings.js';
import { inputAlias, joinPayload, physicalInput } from './inputs.js';
import { bindMaterializedOutput } from './materializedOutput.js';
import { SqlPredicateAdmission } from './predicates.js';
import type { SqlResolution } from './resolution.js';
import {
  arrayAt,
  childPosition,
  isDefault,
  nameAt,
  objectAt,
  payload,
  reject,
  SqlSyntaxTraversal,
  type SqlObject,
  type SqlPath,
  type SqlPosition,
} from './syntax.js';

type FromView = Readonly<{ inputs: readonly SqlInput[]; joins: SqlSelect['joins'] }>;
type FromPosition = Readonly<{ parent: SqlPosition; path: SqlPath; references: SqlReferences }>;

class SqlAdmission {
  private readonly traversal = new SqlSyntaxTraversal();
  readonly selects: SqlSelect[] = [];

  constructor(private readonly resolution: SqlResolution) {}

  select(value: unknown, position: SqlPosition): SqlSelect {
    return this.traversal.visit(value, position, (ast) => this.readSelect(ast, position));
  }

  private readSelect(ast: PostgresAstNode, position: SqlPosition): SqlSelect {
    const { path } = position;
    const statement = selectPayload(ast, path);
    const references: SqlReferences = new Map();
    const from = arrayAt(statement['fromClause'], path).map((value, index) =>
      this.from(value, { parent: position, path: ['fromClause', index], references })
    );
    if (from.length === 0) reject('unsupported_shape', path);
    const inputs = from.flatMap((item) => item.inputs);
    const scope = inputScope(inputs, references, path);
    const outputs = this.outputs(statement['targetList'], scope, position);
    const where = statement['whereClause'];
    if (where !== undefined)
      this.predicate(where, scope, childPosition(position, 'SelectStmt', 'whereClause'));
    const select: SqlSelect = {
      ast,
      statement,
      path,
      targets: [...outputs.values()],
      outputs,
      inputs,
      references,
      joins: from.flatMap((item) => item.joins),
      ...(where === undefined ? {} : { where: objectAt(where, path) }),
    };
    this.selects.push(select);
    return select;
  }

  private outputs(
    value: unknown,
    scope: SqlScope,
    position: SqlPosition
  ): ReadonlyMap<string, SqlTarget> {
    const outputs = new Map<string, SqlTarget>();
    arrayAt(value, position.path).forEach((value, index) => {
      const field = childPosition(position, 'SelectStmt', 'targetList', index);
      const target = this.target(value, scope, field, position.depth === 0);
      if (outputs.has(target.name)) reject('duplicate_binding', field.path);
      outputs.set(target.name, target);
    });
    if (outputs.size === 0) reject('unsupported_shape', position.path);
    return outputs;
  }

  private target(
    value: unknown,
    scope: SqlScope,
    { path, depth }: SqlPosition,
    outermost: boolean
  ): SqlTarget {
    const target = payload(objectAt(value, path), 'ResTarget', ['name', 'val', 'location'], path);
    const valuePath = [...path, 'ResTarget', 'val'];
    const materializing = outermost && this.resolution.generated && this.resolution.scalarSemantics;
    const reference = this.traversal.visit(target['val'], { path: valuePath, depth }, (node) => {
      if (materializing && node['TypeCast'] !== undefined)
        return bindMaterializedOutput(node, scope, valuePath);
      return bindColumn(node, scope, valuePath);
    });
    if (!this.resolution.generated) requireScalar(reference, valuePath);
    const name = target['name'] === undefined ? reference.column : nameAt(target['name'], path);
    return { name, target, value: objectAt(target['val'], path), reference };
  }

  private from(value: unknown, placement: FromPosition): FromView {
    const { parent, path } = placement;
    const position = childPosition(parent, 'SelectStmt', ...path);
    return this.traversal.visit(value, position, (node) => {
      if (node['RangeVar'] !== undefined)
        return { inputs: [physicalInput(node, this.resolution, path, position.path)], joins: [] };
      if (node['RangeSubselect'] !== undefined)
        return { inputs: [this.subquery(node, path, position)], joins: [] };
      return this.join(node, placement, position);
    });
  }

  private subquery(node: SqlObject, path: SqlPath, position: SqlPosition): SqlInput {
    const fullPath = position.path;
    const range = payload(node, 'RangeSubselect', ['subquery', 'alias', 'lateral'], fullPath);
    if (!isDefault(range['lateral'], false)) reject('unsupported_shape', fullPath);
    const alias = inputAlias(range['alias'], undefined, fullPath);
    const select = this.select(
      range['subquery'],
      childPosition(position, 'RangeSubselect', 'subquery')
    );
    return {
      alias,
      columns: new Set(select.outputs.keys()),
      scalarColumns: new Set(
        select.targets.filter(({ reference }) => admitsScalar(reference)).map(({ name }) => name)
      ),
      node,
      range,
      path,
      select,
    };
  }

  private join(
    node: SqlObject,
    { parent, path, references }: FromPosition,
    position: SqlPosition
  ): FromView {
    const join = joinPayload(node, this.resolution.generated, position.path);
    const joinPath = [...path, 'JoinExpr'];
    const nested = { ...parent, depth: position.depth };
    const left = this.from(join['larg'], {
      parent: nested,
      path: [...joinPath, 'larg'],
      references,
    });
    const right = this.from(join['rarg'], {
      parent: nested,
      path: [...joinPath, 'rarg'],
      references,
    });
    const inputs = [...left.inputs, ...right.inputs];
    const scope = inputScope(inputs, references, position.path);
    if (join['quals'] !== undefined)
      this.predicate(join['quals'], scope, childPosition(position, 'JoinExpr', 'quals'));
    return { inputs, joins: [...left.joins, ...right.joins, { path: joinPath, payload: join }] };
  }

  private predicate(value: unknown, scope: SqlScope, position: SqlPosition): void {
    new SqlPredicateAdmission(this.resolution, this.traversal, scope).admit(value, position);
  }
}

function selectPayload(ast: PostgresAstNode, path: SqlPath): SqlObject {
  const statement = payload(
    ast,
    'SelectStmt',
    ['targetList', 'fromClause', 'whereClause', 'op', 'limitOption', 'all'],
    path
  );
  if (!isDefault(statement['op'], 'SETOP_NONE')) reject('unsupported_shape', path);
  if (!isDefault(statement['limitOption'], 'LIMIT_OPTION_DEFAULT'))
    reject('unsupported_shape', path);
  if (!isDefault(statement['all'], false)) reject('unsupported_shape', path);
  return statement;
}

function isColumnOutput({ value }: SqlTarget): boolean {
  return value['ColumnRef'] !== undefined || value['TypeCast'] !== undefined;
}

/** A wrapper may rename or reorder every child field. Inner casts never pass target admission. */
export function isDirectViewProjection(select: SqlSelect): boolean {
  if (select.inputs.length !== 1 || select.where !== undefined) return false;
  const child = select.inputs[0]?.select;
  if (child && child.outputs.size !== select.targets.length) return false;
  // Admission has already bound each direct column or the materializer's final scalar cast.
  if (!select.targets.every(isColumnOutput)) return false;
  const used = new Set(select.targets.map(({ reference }) => reference.column));
  return used.size === select.targets.length;
}

export function admitSqlAst(ast: PostgresAstNode, resolution: SqlResolution): readonly SqlSelect[] {
  const admission = new SqlAdmission(resolution);
  admission.select(ast, { path: [], depth: 0 });
  return admission.selects;
}
