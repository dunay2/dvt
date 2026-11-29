/** Project confirmed catalog identities into insertable SQL references for the active dialect. */
import { DvtTransformResultTargetV1Schema, type DbtProjectGraphProjection } from '@dvt/contracts';
import type { CanonicalNode } from '../../types/canonical';
import {
  readDvtNodeConfig,
  readDvtString,
  resolveEffectiveDvtConnectionRef,
} from '../canvas/canvasDvtSourceAuthoring';
import { canvasDbtModelDefinitionId } from '../canvas/canvasDbtModelReference';
import {
  mergeCanvasExplorerModels,
  projectCanvasExplorerFileModels,
  projectCanvasExplorerModels,
} from '../canvas/explorer/canvasExplorerItems';

type References = Partial<Record<'dbt' | 'postgresql' | 'snowflake', string>>;
export type TemplateProjectModel = {
  id: string;
  label: string;
  isSource: boolean;
  context?: string;
  references: References;
};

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

type DbtResource = DbtProjectGraphProjection['nodes'][number];

function dbtReference(resource: DbtResource, sources: readonly DbtResource[]): string | undefined {
  const { name, packageName, sourceName, resourceType } = resource;
  if (resourceType === 'model') {
    if (resource.uniqueId !== `model.${packageName}.${name}`) return undefined;
    return `{{ ref(${JSON.stringify(packageName)}, ${JSON.stringify(name)}) }}`;
  }
  if (resourceType !== 'source' || !sourceName) return undefined;
  const matches = sources.filter((item) => item.sourceName === sourceName && item.name === name);
  return matches.length === 1
    ? `{{ source(${JSON.stringify(sourceName)}, ${JSON.stringify(name)}) }}`
    : undefined;
}

function physicalReference(node: CanonicalNode | undefined, isSource: boolean): string | undefined {
  if (!node) return undefined;
  return isSource ? sourceRelation(node) : materializedRelation(node);
}

function referenceForDefinition(
  identity: { canvasId: string; uniqueId: string } | undefined,
  graphId: string | undefined,
  byIdentity: ReadonlyMap<string, DbtResource>,
  sources: readonly DbtResource[]
): string | undefined {
  if (!identity || identity.canvasId !== graphId) return undefined;
  const resource = byIdentity.get(identity.uniqueId);
  return resource && dbtReference(resource, sources);
}

export function projectTemplateModels(
  nodes: readonly CanonicalNode[],
  projection?: DbtProjectGraphProjection,
  canvasId?: string
): TemplateProjectModel[] {
  const registered = projectCanvasExplorerModels(nodes, canvasId);
  const graphId = projection?.authorityBinding.canvasId;
  const resources = projection?.nodes ?? [];
  const discovered = projection ? projectCanvasExplorerFileModels(projection) : [];
  const sources = resources.filter((n) => n.resourceType === 'source');
  const catalog = mergeCanvasExplorerModels(registered, [
    ...discovered,
    ...sources.map((n) => ({
      id: canvasDbtModelDefinitionId(graphId!, n.uniqueId),
      label: n.name,
      resourceKind: 'source' as const,
      definitionIdentity: { canvasId: graphId!, uniqueId: n.uniqueId },
    })),
  ]);
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const byIdentity = new Map(resources.map((n) => [n.uniqueId, n]));
  return catalog.map((item) => {
    const references: References = {};
    const isSource = item.resourceKind === 'source';
    const sql = physicalReference(byId.get(item.id), isSource);
    if (sql) references.postgresql = sql;
    const dbt = referenceForDefinition(item.definitionIdentity, graphId, byIdentity, sources);
    if (dbt) references.dbt = dbt;
    return {
      id: item.id,
      label: item.label,
      isSource,
      context: item.description,
      references,
    };
  });
}
