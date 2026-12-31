/** Read physical dbt bindings and normalize the values accepted by the graph metadata codec. */
import { isRecord } from '../../types/canonicalGuards';
import type { CanonicalNode } from '../../types/canonical';
import { normalizeDbtIdentifier } from '../../plugins/dbt/dbtIdentifier';
import type { DbtNodeAuthoringMetadata, DbtModelProjectionColumn } from './canvasDbtAuthoringModel';

const DEFAULT_MATERIALIZATION = 'view';
const VALID_MATERIALIZATIONS = new Set(['view', 'table', 'incremental', 'ephemeral']);

export function readString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}

export function readProjectionColumns(value: unknown): readonly DbtModelProjectionColumn[] | null {
  if (!Array.isArray(value)) return null;
  const columns: DbtModelProjectionColumn[] = [];
  const names = new Set<string>();
  for (const candidate of value) {
    if (!isRecord(candidate)) return null;
    const name = readString(candidate.name);
    if (name == null || names.has(name)) return null;
    if (typeof candidate.output !== 'boolean') return null;
    names.add(name);
    columns.push({ name, output: candidate.output });
  }
  return columns;
}

export function readNodeMetadataRecord(
  node: Pick<CanonicalNode, 'metadata'>,
  key: string
): Record<string, unknown> | undefined {
  const value = node.metadata?.[key];
  return isRecord(value) ? value : undefined;
}

export function normalizeMaterialized(value: string | undefined): string {
  const normalized = normalizeDbtIdentifier(value, DEFAULT_MATERIALIZATION);
  return VALID_MATERIALIZATIONS.has(normalized) ? normalized : DEFAULT_MATERIALIZATION;
}

// An empty authored string clears an imported binding. Only an absent field inherits it.
function bindingValue(authored: unknown, imported: unknown): string | undefined {
  return typeof authored === 'string' ? authored.trim() : readString(imported);
}

export function readPhysicalBinding(
  kind: string,
  dbt: Record<string, unknown> | undefined,
  imported?: CanonicalNode['metadata']
): Pick<DbtNodeAuthoringMetadata, 'alias' | 'database' | 'identifier'> {
  if (kind === 'dvt:transform') {
    const alias = bindingValue(dbt?.alias, imported?.modelAlias);
    return alias === undefined ? {} : { alias };
  }
  const database = bindingValue(dbt?.database, imported?.database);
  const identifier = bindingValue(dbt?.identifier, imported?.tableIdentifier);
  return {
    ...(database === undefined ? {} : { database }),
    ...(identifier === undefined ? {} : { identifier }),
  };
}

export function firstString(...candidates: unknown[]): string | undefined {
  return candidates.map(readString).find((value) => value !== undefined);
}
