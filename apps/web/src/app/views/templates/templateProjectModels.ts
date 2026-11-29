/** Project confirmed catalog identities into insertable SQL references for the active dialect. */
import type { DbtProjectGraphProjection } from '@dvt/contracts';
import type { CanonicalNode } from '../../types/canonical';
import { physicalReference } from './templatePostgresRelation';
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
