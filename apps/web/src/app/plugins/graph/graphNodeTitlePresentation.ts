/** Owned concern: project canonical graph node identity into human-readable card titles. */
import { ConnectedSourceRefSchema } from '@dvt/contracts';

import type { PluginNodeKind } from '../../types/canonical';
import {
  recordValue,
  resolveGraphNodeRelationParts,
  stringValue,
} from './graphNodeCardStrategyUtils';

export type GraphNodeTitlePresentationInput = Readonly<{
  nodeName: string;
  pluginId?: string;
  kind: PluginNodeKind;
  metadata: Record<string, unknown>;
  data?: Record<string, unknown>;
}>;

export type GraphNodeTitlePresentation = Readonly<{
  title: string;
  technicalName: string | null;
}>;

export function titleCaseIdentifier(value: string): string {
  return value
    .split(/[_\s.-]+/u)
    .filter((part) => part.length > 0)
    .map((part) => `${part.slice(0, 1).toUpperCase()}${part.slice(1).toLowerCase()}`)
    .join(' ');
}

function displayIdentifier(value: string, uppercaseHint?: string | null): string {
  const hint =
    uppercaseHint &&
    /^[A-Z0-9]{2,}$/u.test(uppercaseHint) &&
    uppercaseHint.toLocaleLowerCase() === value.toLocaleLowerCase()
      ? uppercaseHint
      : null;
  return hint ?? titleCaseIdentifier(value);
}

function sourceGroup(data: Record<string, unknown>): string | null {
  return (
    stringValue(data.sourceName) ??
    stringValue(recordValue(data.dbt).sourceName) ??
    stringValue(recordValue(data.config).sourceName)
  );
}

function warehouseTitle(
  metadata: Record<string, unknown>,
  { table, database, schema }: ReturnType<typeof resolveGraphNodeRelationParts>
): string | undefined {
  if (table) return table;
  if (!database || !schema) return undefined;
  const ref = ConnectedSourceRefSchema.safeParse(metadata.connectedSourceRef);
  const provider = ref.success ? ref.data.connectionRef.provider : database;
  return `${titleCaseIdentifier(provider)} · ${schema}`;
}

function sourceTitle({
  metadata,
  pluginId,
  data = {},
}: GraphNodeTitlePresentationInput): string | undefined {
  const physical = stringValue(metadata.tableIdentifier) ?? stringValue(data.tableIdentifier);
  if (physical) return physical;

  const relation = resolveGraphNodeRelationParts(metadata, data);
  if (pluginId === 'dvt.warehouse-source') return warehouseTitle(metadata, relation);
  const { database, schema, table } = relation;
  const group = sourceGroup(metadata) ?? sourceGroup(data);
  if (group && table) return `${displayIdentifier(group, schema)} ${titleCaseIdentifier(table)}`;
  if (database && schema) return `${titleCaseIdentifier(database)} · ${schema}`;
  return undefined;
}

export function buildGraphNodeTitlePresentation(
  input: GraphNodeTitlePresentationInput
): GraphNodeTitlePresentation {
  const source = input.kind === 'dvt:source' ? sourceTitle(input) : undefined;
  return {
    title: source ?? titleCaseIdentifier(input.nodeName),
    technicalName: input.nodeName,
  };
}
