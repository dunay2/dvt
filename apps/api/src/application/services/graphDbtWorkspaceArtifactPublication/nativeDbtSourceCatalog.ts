/** Validate project-owned dbt aliases against the same physical leaves used by the projection. */
import { CanvasTransformProjectionUnavailableError } from '../../ports/canvasTransformSql.js';
import type { WorkspaceFileContent } from '../../ports/workspaceFiles.js';
import type { DvtTerminalTransformClosure } from '../resolveDvtTerminalTransformClosure.js';
import { readExistingSourceDocument } from '../warehouseSourceYamlDocument.js';
import {
  InvalidWarehouseSourceYamlError,
  type SourceYamlDocument,
} from '../warehouseSourceYamlTypes.js';

import {
  registerDbtSource,
  type DbtPhysicalBinding,
  type DbtSourceBindings,
} from './nativeDbtSourceBinding.js';

type Sources = DvtTerminalTransformClosure['sources'];
type Declaration = Readonly<{ file: WorkspaceFileContent; document: SourceYamlDocument }>;

function invalid(): never {
  throw new CanvasTransformProjectionUnavailableError('projection_unsupported');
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

/** Include the source files in the atomic read set without proposing edits to them. */
export async function verifiedDbtSources(
  sources: Sources,
  read: (path: string) => Promise<WorkspaceFileContent | null>
): Promise<{
  bindings: DbtSourceBindings;
  files: readonly WorkspaceFileContent[];
}> {
  const declarations = new Map<string, Declaration>();
  const bindings = new Map<string, DbtPhysicalBinding>();
  for (const entry of sources) {
    const path = entry.node.path;
    if (!path?.startsWith('models/sources/')) continue;
    if (!/^models\/sources\/[a-zA-Z0-9_.-]+\.ya?ml$/u.test(path)) invalid();
    const source = declarations.get(path) ?? declaration(await read(path));
    declarations.set(path, source);
    registerDbtSource(bindings, entry, source.document);
  }
  return { bindings, files: [...declarations.values()].map((item) => item.file) };
}
