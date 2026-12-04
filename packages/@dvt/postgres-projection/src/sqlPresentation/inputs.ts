import type { SqlInput } from './bindings.js';
import { relationKey, type SqlResolution } from './resolution.js';
import {
  isDefault,
  keys,
  nameAt,
  objectAt,
  payload,
  reject,
  type SqlObject,
  type SqlPath,
} from './syntax.js';

const generatedOuterJoins = new Set(['JOIN_LEFT', 'JOIN_RIGHT', 'JOIN_FULL']);

export function inputAlias(value: unknown, fallback: string | undefined, path: SqlPath): string {
  if (value === undefined)
    return fallback ?? reject('unsupported_shape', path, 'Subquery alias is required.');
  const alias = objectAt(value, path);
  keys(alias, ['aliasname'], path);
  return nameAt(alias['aliasname'], path);
}

export function physicalInput(
  node: SqlObject,
  resolution: SqlResolution,
  path: SqlPath,
  fullPath: SqlPath
): SqlInput {
  const range = payload(
    node,
    'RangeVar',
    ['catalogname', 'schemaname', 'relname', 'alias', 'inh', 'relpersistence', 'location'],
    fullPath
  );
  requireCurrentCatalog(range['catalogname'], resolution, fullPath);
  const table = nameAt(range['relname'], fullPath);
  const key = inputKey(range, table, resolution, fullPath);
  const columns = resolution.sources.get(key);
  if (columns === undefined)
    reject('unknown_reference', fullPath, 'The input has no column resolution evidence.');
  validateRangeMetadata(range, fullPath);
  const scalarColumns = resolution.scalarSources.get(key);
  return {
    alias: inputAlias(range['alias'], table, fullPath),
    columns,
    node,
    range,
    path,
    ...(scalarColumns === undefined ? {} : { scalarColumns }),
  };
}

function requireCurrentCatalog(value: unknown, resolution: SqlResolution, path: SqlPath): void {
  if (value === undefined) return;
  if (nameAt(value, path) !== resolution.currentDatabase)
    reject(
      'missing_resolution',
      path,
      'A qualified catalog requires exact native database evidence.'
    );
}

function inputKey(
  range: SqlObject,
  table: string,
  resolution: SqlResolution,
  path: SqlPath
): string {
  if (!resolution.logical) return relationKey(nameAt(range['schemaname'], path), table);
  if (range['schemaname'] !== undefined || range['catalogname'] !== undefined)
    reject('unsupported_shape', path, 'A saved Model input requires an unqualified logical name.');
  return table;
}

function validateRangeMetadata(range: SqlObject, path: SqlPath): void {
  const message = 'Unsupported physical range metadata.';
  if (range['inh'] !== undefined && typeof range['inh'] !== 'boolean')
    reject('unsupported_shape', path, message);
  if (!isDefault(range['relpersistence'], 'p')) reject('unsupported_shape', path, message);
}

export function joinPayload(node: SqlObject, generated: boolean, path: SqlPath): SqlObject {
  const join = payload(
    node,
    'JoinExpr',
    [
      'jointype',
      'isNatural',
      'larg',
      'rarg',
      'usingClause',
      'join_using_alias',
      'quals',
      'alias',
      'rtindex',
    ],
    path
  );
  const message = 'JOIN is outside the explicit unaliased profile.';
  if (!joinTypeAdmitted(join['jointype'], generated)) reject('unsupported_shape', path, message);
  if (!isDefault(join['isNatural'], false)) reject('unsupported_shape', path, message);
  if (!emptyUsingClause(join['usingClause'])) reject('unsupported_shape', path, message);
  if (join['join_using_alias'] != null || join['alias'] != null)
    reject('unsupported_shape', path, message);
  if (!isDefault(join['rtindex'], 0)) reject('unsupported_shape', path, message);
  return join;
}

function joinTypeAdmitted(type: unknown, generated: boolean): boolean {
  if (type === 'JOIN_INNER') return true;
  if (typeof type !== 'string') return false;
  return generated && generatedOuterJoins.has(type);
}

function emptyUsingClause(value: unknown): boolean {
  if (value === undefined) return true;
  return Array.isArray(value) && value.length === 0;
}
