/** Only a single, unambiguous dbt declaration may acquire a new physical binding. */
import type {
  ConnectedSourceRef,
  RelationalSourceObject,
  WorkspaceGraphAuthoringNode,
} from '@dvt/contracts';

import {
  WarehouseSourceRebindBindingConflictError,
  type RebindWarehouseSourceInput,
} from '../ports/warehouseSourceRebind.js';
import type { IWorkspaceFileRepository } from '../ports/workspaceFiles.js';

import type { SourceYamlRebindPlan } from './warehouseSourceRebindArtifactTransaction.js';
import { readExistingSourceDocument, serializeSourceDocument } from './warehouseSourceYaml.js';
import { buildGovernedSourceMetadata } from './warehouseSourceYamlMerge.js';

type SourceDocument = ReturnType<typeof readExistingSourceDocument>;
type BindingChange = {
  workspaceFiles: Pick<IWorkspaceFileRepository, 'getFileContent'>;
  scope: RebindWarehouseSourceInput['scope'];
  node: WorkspaceGraphAuthoringNode;
  targetRef: ConnectedSourceRef;
  targetObject: RelationalSourceObject;
  databaseUser: string;
};

function parseSource(content: string): SourceDocument {
  try {
    return readExistingSourceDocument(content);
  } catch {
    throw new WarehouseSourceRebindBindingConflictError(
      'The persisted dbt source artifact cannot be decoded safely.'
    );
  }
}

function namedEntry<T extends { name: string }>(
  entries: readonly T[],
  name: string,
  kind: string
): T {
  const matches = entries.filter((candidate) => candidate.name === name);
  if (matches.length !== 1)
    throw new WarehouseSourceRebindBindingConflictError(
      `The bound dbt source ${kind} is ambiguous.`
    );
  return matches[0]!;
}

function checkGroup(source: SourceDocument['sources'][number], input: BindingChange): void {
  const changesSharedBinding =
    (source.database ?? input.node.metadata?.database) !== input.targetObject.locator.catalog ||
    (source.schema ?? input.node.metadata?.schema) !== input.targetObject.locator.schema;
  if (changesSharedBinding && source.tables.length !== 1) {
    throw new WarehouseSourceRebindBindingConflictError(
      'A shared dbt source group cannot change database/schema through a single-Source rebind.'
    );
  }
}

export async function buildSourceYamlRebindPlan(
  input: BindingChange
): Promise<SourceYamlRebindPlan> {
  const path = bindingPart(input.node.path);
  const sourceName = bindingPart(input.node.metadata?.sourceName);
  const tableName = bindingPart(input.node.metadata?.tableName);
  const previousFile = await input.workspaceFiles.getFileContent(input.scope, path);
  const document = parseSource(previousFile.content);
  const source = namedEntry(document.sources, sourceName, 'declaration');
  const table = namedEntry(source.tables, tableName, 'table');
  checkGroup(source, input);
  const { identifier: _oldIdentifier, ...tableWithoutIdentifier } = table;
  const nextTable = {
    ...tableWithoutIdentifier,
    ...(tableName === input.targetObject.locator.name
      ? {}
      : { identifier: input.targetObject.locator.name }),
    metadata: buildGovernedSourceMetadata(
      table.metadata,
      input.targetRef.connectionRef.connectionId,
      input.databaseUser
    ),
  };
  const nextSource = {
    ...source,
    database: input.targetObject.locator.catalog,
    schema: input.targetObject.locator.schema,
    tables: source.tables.map((candidate) => (candidate === table ? nextTable : candidate)),
  };
  return {
    path,
    previousFile,
    content: serializeSourceDocument({
      ...document,
      sources: document.sources.map((candidate) => (candidate === source ? nextSource : candidate)),
    }),
  };
}

function bindingPart(value: unknown): string {
  if (typeof value === 'string' && value.trim().length > 0) return value.trim();
  throw new WarehouseSourceRebindBindingConflictError(
    'The logical Source is missing its canonical dbt source artifact binding.'
  );
}
