/** Keep a materializer cast on the final SELECT while rebinding only its column operand. */
import { isAdmittedPostgresDecimal } from '@dvt/contracts';

import { bindColumn, requireScalar, type SqlScope, type SqlReference } from './bindings.js';
import {
  arrayAt,
  keys,
  namesAt,
  objectAt,
  payload,
  reject,
  type SqlObject,
  type SqlPath,
} from './syntax.js';

function modifier(value: unknown, path: SqlPath): number {
  const literal = payload(objectAt(value, path), 'A_Const', ['ival'], path);
  const number = payload(literal, 'ival', ['ival'], path)['ival'];
  if (typeof number !== 'number') reject('unsupported_shape', path);
  return number;
}

function admittedOutputType(type: SqlObject, path: SqlPath): boolean {
  keys(type, ['names', 'typmods', 'typemod'], path);
  const names = namesAt(type['names'], path);
  if (type['typemod'] !== -1) return false;
  if (names.length !== 2 || names[0] !== 'pg_catalog') return false;
  const args = arrayAt(type['typmods'], path);
  if (names[1] === 'text') return args.length === 0;
  if (names[1] !== 'numeric' || args.length !== 2) return false;
  return isAdmittedPostgresDecimal(modifier(args[0], path), modifier(args[1], path));
}

/** Only the outer target list can keep the conversion across projection fusion. */
export function bindMaterializedOutput(
  node: SqlObject,
  scope: SqlScope,
  path: SqlPath
): SqlReference {
  const cast = payload(node, 'TypeCast', ['arg', 'typeName'], path);
  if (!admittedOutputType(objectAt(cast['typeName'], path), path))
    reject('unsupported_shape', path);
  const reference = bindColumn(objectAt(cast['arg'], path), scope, path);
  requireScalar(reference, path);
  return reference;
}
