/** Resolve physical PostgreSQL identifiers for template insertion from a confirmed Canvas node. */
import { DvtTransformResultTargetV1Schema } from '@dvt/contracts';
import type { CanonicalNode } from '../../types/canonical';
import {
  readDvtNodeConfig,
  readDvtString,
  resolveEffectiveDvtConnectionRef,
} from '../canvas/canvasDvtSourceAuthoring';

function quotedRelation(schema: string, relation: string): string {
  return [schema, relation].map((part) => '"' + part.replaceAll('"', '""') + '"').join('.');
}

function materializedRelation(node: CanonicalNode): string | undefined {
  const config = readDvtNodeConfig(node);
  if (config.materialized === 'ephemeral') return undefined;
  const target = DvtTransformResultTargetV1Schema.safeParse(config.resultTarget);
  return target.success ? quotedRelation(target.data.schema, target.data.relation) : undefined;
}

function sourceRelation(node: CanonicalNode): string | undefined {
  const config = readDvtNodeConfig(node);
  try {
    if (resolveEffectiveDvtConnectionRef(node)?.provider !== 'postgres') return undefined;
  } catch {
    return undefined;
  }
  const schema = readDvtString(node.metadata?.schema) ?? readDvtString(config.schema);
  const table =
    readDvtString(node.metadata?.tableIdentifier) ??
    readDvtString(node.metadata?.tableName) ??
    readDvtString(config.table);
  return schema && table ? quotedRelation(schema, table) : undefined;
}

export function physicalReference(
  node: CanonicalNode | undefined,
  isSource: boolean
): string | undefined {
  if (!node) return undefined;
  return isSource ? sourceRelation(node) : materializedRelation(node);
}
