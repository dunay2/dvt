import { keys, objectAt, reject, type SqlPath } from './syntax.js';

const integerMin = -9223372036854775808n;
const integerMax = 9223372036854775807n;
const floatLiteral = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;

function isInteger(value: unknown): boolean {
  if (typeof value === 'number') return Number.isSafeInteger(value);
  return typeof value === 'bigint' && value >= integerMin && value <= integerMax;
}

const literalValidators: Readonly<Record<string, (value: unknown) => boolean>> = {
  ival: isInteger,
  fval: (value) => typeof value === 'string' && floatLiteral.test(value),
  sval: (value) => typeof value === 'string',
  boolval: (value) => typeof value === 'boolean',
};

// libpg-query omits protobuf scalar defaults inside the selected literal arm.
const scalarDefaults: Readonly<Record<string, unknown>> = { ival: 0, boolval: false };

export function literal(payload: unknown, path: SqlPath): 'value' | 'boolean' {
  const value = objectAt(payload, path);
  keys(value, ['isnull', 'ival', 'fval', 'sval', 'boolval', 'location'], path);
  const present = Object.keys(literalValidators).filter((key) => value[key] !== undefined);
  if (value['isnull'] === true && present.length === 0) return 'boolean';
  if (value['isnull'] !== undefined && value['isnull'] !== false)
    reject('unsupported_shape', path, 'Malformed scalar literal.');
  if (present.length !== 1) reject('unsupported_shape', path, 'Malformed scalar literal.');
  const kind = present[0];
  if (kind === undefined) reject('unsupported_shape', path, 'Literal value is absent.');
  const inner = objectAt(value[kind], path);
  keys(inner, [kind], path);
  if (!literalValidators[kind]?.(inner[kind] ?? scalarDefaults[kind]))
    reject('unsupported_shape', path, 'Unsupported scalar literal.');
  return kind === 'boolval' ? 'boolean' : 'value';
}
