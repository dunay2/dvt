/** Recognize spellings and modifiers of builtin PostgreSQL CAST targets. */
import type { PostgresAstNode } from '../postgresAst.js';

import { integerText, sqlList, sqlObject } from './context.js';
import { sqlIdentifier } from './references.js';

export function builtinTypeName(type: PostgresAstNode): string | undefined {
  if (sqlList(type['arrayBounds']).length > 0) return;
  if (type['setof'] === true || type['pct_type'] === true) return;
  const names = sqlList(type['names']).map(sqlIdentifier);
  const name = builtinIdentifier(names);
  // A quoted type name cannot supply the parser's precision and scale modifiers.
  if (!name || name.includes('(')) return;
  const modifiers = sqlList(type['typmods']);
  if (!modifiers.length) return name;
  return decimalTypeName(name, modifiers);
}

function builtinIdentifier(names: readonly string[]): string | undefined {
  if (names.length === 1) return names[0];
  if (names.length === 2 && names[0] === 'pg_catalog') return names[1];
  return undefined;
}

function decimalTypeName(name: string, modifiers: readonly unknown[]): string | undefined {
  if (name !== 'numeric' && name !== 'decimal') return;
  if (modifiers.length > 2) return;
  const values = modifiers.map((modifier) =>
    integerText(sqlObject(sqlObject(modifier)['A_Const']))
  );
  if (values.every((value) => typeof value === 'string' && /^\d+$/.test(value)))
    return `${name}(${values.join(',')})`;
  return undefined;
}
