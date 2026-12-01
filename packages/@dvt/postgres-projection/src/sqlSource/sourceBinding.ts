/** Bind a PostgreSQL FROM reference to one prepared input and expose its lexical qualifiers. */
import { buildRelationalSourceObjectId } from '@dvt/contracts';

import type { PostgresAstNode } from '../postgresAst.js';

import {
  sourceError,
  type ModelSqlSourceInput,
  type SqlCompilationState,
  type SqlScope,
} from './context.js';
import { readSourceOccurrence } from './occurrence.js';
import { sourceAlias } from './references.js';

function matchesPhysicalPath(input: ModelSqlSourceInput, path: readonly string[]): boolean {
  if (!('sourceRef' in input.source)) return false;
  const [catalog, schema, table] = path;
  const { names, sourceRef } = input.source;
  if (path.length === 3) {
    const objectId = buildRelationalSourceObjectId({
      kind: 'relation',
      catalog: catalog!,
      schema: schema!,
      name: table!,
      relationType: 'table',
    });
    if (sourceRef.sourceObjectId !== objectId) return false;
  }
  const object = path.slice(-2);
  return object.every((part, index) => part === names[names.length - object.length + index]);
}

function selectInput(
  matching: readonly ModelSqlSourceInput[],
  path: readonly string[],
  alias: string | null,
  range: PostgresAstNode
): ModelSqlSourceInput {
  if (matching.length === 1) return matching[0]!;
  if (matching.length === 0)
    return sourceError(
      'unknown_input',
      `Input ${path.join('.')} is outside the prepared Model context. Use a published Model or a connected Source.`,
      range
    );
  const selected =
    alias == null
      ? []
      : matching.filter(
          (input) => input.sqlName === alias || input.retainedRead?.binding.displayName === alias
        );

  if (selected.length === 1) return selected[0]!;
  return sourceError(
    'ambiguous_reference',
    `Input ${path.join('.')} matches multiple prepared occurrences. Use a unique logical name or alias.`,
    range
  );
}

function inputCandidates(
  inputs: readonly ModelSqlSourceInput[],
  path: readonly string[]
): readonly ModelSqlSourceInput[] {
  if (path.length === 1) {
    const name = path[0]!;
    const primary = inputs.filter((input) => input.sqlName === name);
    if (primary.length > 0) return primary;
    const aliases = inputs.filter((input) => input.aliases?.includes(name));
    if (aliases.length > 0) return aliases;
  }
  return inputs.filter((input) => matchesPhysicalPath(input, path));
}

export function bindSourceRange(state: SqlCompilationState, range: PostgresAstNode): SqlScope {
  const table = range['relname'];
  if (typeof table !== 'string')
    return sourceError('unknown_input', 'Expected a prepared Model input name.', range);
  const inputs = state.context.inputs;
  const alias = sourceAlias(range['alias']);
  const qualifier = alias ?? table;
  const path = [range['catalogname'], range['schemaname'], table].filter(
    (part): part is string => typeof part === 'string'
  );
  const input = selectInput(inputCandidates(inputs, path), path, alias, range);
  const scope = readSourceOccurrence(state, input, qualifier);
  return alias == null && path.length > 1
    ? { ...scope, bindings: scope.bindings.map((binding) => ({ ...binding, physicalPath: path })) }
    : scope;
}
