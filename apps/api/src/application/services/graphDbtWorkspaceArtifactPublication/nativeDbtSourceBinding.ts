/** Match a logical dbt alias to exactly one authorized physical relation. */
import { CanvasTransformProjectionUnavailableError } from '../../ports/canvasTransformSql.js';
import { verifiedSourceLocator } from '../dvtSourceCoverage.js';
import type { DvtTerminalTransformClosure } from '../resolveDvtTerminalTransformClosure.js';
import type { SourceYamlDocument } from '../warehouseSourceYamlTypes.js';

export type DbtPhysicalBinding = Readonly<{
  schema: string;
  table: string;
  sourceName: string;
  tableName: string;
}>;
type Sources = DvtTerminalTransformClosure['sources'];

export type DbtSourceBindings = ReadonlyMap<string, DbtPhysicalBinding>;
export function sourceBindingKey(schema: string, table: string): string {
  return JSON.stringify([schema, table]);
}

function invalid(): never {
  throw new CanvasTransformProjectionUnavailableError('projection_unsupported');
}

function declaredName(raw: unknown): string {
  if (typeof raw !== 'string' || !/^[a-zA-Z0-9_]+$/u.test(raw)) invalid();
  return raw;
}

function uniqueNamed<T extends { readonly name: string }>(entries: readonly T[], name: string): T {
  const matches = entries.filter((entry) => entry.name === name);
  if (matches.length !== 1) invalid();
  return matches[0]!;
}

function verifiedBinding(item: Sources[number], document: SourceYamlDocument): DbtPhysicalBinding {
  const { node, ref } = item;
  const locator = verifiedSourceLocator([item], ref);
  if (!locator) invalid();
  const sourceName = declaredName(node.metadata?.['sourceName']);
  const tableName = declaredName(node.metadata?.['tableName']);
  const source = uniqueNamed(document.sources, sourceName);
  if (source.schema !== locator.schema || source.database !== locator.catalog) invalid();
  const table = uniqueNamed(source.tables, tableName);
  if ((table.identifier ?? table.name) !== locator.name) invalid();
  return { sourceName, tableName, schema: locator.schema, table: locator.name };
}

export function registerDbtSource(
  bindings: Map<string, DbtPhysicalBinding>,
  item: Sources[number],
  document: SourceYamlDocument
): void {
  const next = verifiedBinding(item, document);
  const id = sourceBindingKey(next.schema, next.table);
  const current = bindings.get(id);
  if (!current) {
    bindings.set(id, next);
    return;
  }
  if (current.sourceName !== next.sourceName || current.tableName !== next.tableName) invalid();
}
