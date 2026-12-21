/** Validate project-owned dbt aliases against the same physical leaves used by the projection. */
import { CanvasTransformProjectionUnavailableError } from '../../ports/canvasTransformSql.js';
import type { WorkspaceFileContent } from '../../ports/workspaceFiles.js';
import { verifiedSourceLocator } from '../dvtSourceCoverage.js';
import type { DvtTerminalTransformClosure } from '../resolveDvtTerminalTransformClosure.js';
import { readExistingSourceDocument } from '../warehouseSourceYamlDocument.js';
import {
  InvalidWarehouseSourceYamlError,
  type SourceYamlDocument,
} from '../warehouseSourceYamlTypes.js';

export type DbtPhysicalBinding = Readonly<{
  schema: string;
  table: string;
  sourceName: string;
  tableName: string;
}>;
type Sources = DvtTerminalTransformClosure['sources'];
type Declaration = Readonly<{ file: WorkspaceFileContent; document: SourceYamlDocument }>;

function invalid(): never {
  throw new CanvasTransformProjectionUnavailableError('projection_unsupported');
}

function declaredName(raw: unknown): string {
  if (typeof raw !== 'string' || !/^[a-zA-Z0-9_]+$/u.test(raw)) invalid();
  return raw;
}

function declaration(file: WorkspaceFileContent | null): Declaration {
  if (!file) invalid();
  try {
    return { file, document: readExistingSourceDocument(file.content) };
  } catch (error) {
    if (error instanceof InvalidWarehouseSourceYamlError) invalid();
    throw error;
  }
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

function remember(bindings: DbtPhysicalBinding[], next: DbtPhysicalBinding): void {
  const match = bindings.find((b) => b.schema === next.schema && b.table === next.table);
  if (!match) bindings.push(next);
  else if (match.sourceName !== next.sourceName || match.tableName !== next.tableName) invalid();
}

/** Include the source files in the atomic read set without proposing edits to them. */
export async function verifiedDbtSources(
  sources: Sources,
  read: (path: string) => Promise<WorkspaceFileContent | null>
): Promise<{
  bindings: readonly DbtPhysicalBinding[];
  files: readonly WorkspaceFileContent[];
}> {
  const declarations = new Map<string, Declaration>();
  const bindings: DbtPhysicalBinding[] = [];
  for (const entry of sources) {
    const path = entry.node.path;
    if (!path?.startsWith('models/sources/')) continue;
    if (!/^models\/sources\/[a-zA-Z0-9_.-]+\.ya?ml$/u.test(path)) invalid();
    const source = declarations.get(path) ?? declaration(await read(path));
    declarations.set(path, source);
    remember(bindings, verifiedBinding(entry, source.document));
  }
  return { bindings, files: [...declarations.values()].map((item) => item.file) };
}
