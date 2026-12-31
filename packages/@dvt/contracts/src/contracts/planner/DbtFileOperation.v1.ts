/**
 * Owned concern: project a named file command and its single target onto admitted dbt steps.
 * @baseline ADR-0060: native resource identity and materialization come from the manifest.
 * @decision Build follows the model closure. The two metadata commands never schedule a write.
 * @consequence An unavailable resource cannot silently fall back to the workspace selection.
 * @version 1.0.0
 */
import { z } from 'zod';

import type { DbtProjectGraphProjection } from './DbtProjectGraphProjection.v1.js';
import type { GenericGraphNodeV1 } from './ExecutionPlan.v1.js';
import { KNOWN_STEP_KINDS } from './StepKindRegistry.v1.js';

export const DbtFileOperationSchema = z
  .object({
    command: z.enum(['build', 'source freshness', 'docs generate']),
    resourceId: z.string().trim().min(1).max(512),
  })
  .strict();

export type DbtFileOperation = z.infer<typeof DbtFileOperationSchema>;
const operationKinds = {
  'source freshness': KNOWN_STEP_KINDS.DBT_SOURCE_FRESHNESS,
  'docs generate': KNOWN_STEP_KINDS.DBT_DOCS,
  build: KNOWN_STEP_KINDS.DBT_BUILD,
} as const satisfies Record<DbtFileOperation['command'], string>;
export type DbtFileOperationStepKind = (typeof operationKinds)[keyof typeof operationKinds];
export const DBT_FILE_OPERATION_STEP_KINDS = Object.freeze(operationKinds);
const explicitKinds: ReadonlySet<string> = new Set(Object.values(operationKinds));
export function isDbtFileOperationStepKind(kind: string): boolean {
  return explicitKinds.has(kind);
}
type Resource = DbtProjectGraphProjection['nodes'][number];

export function canTargetDbtFileOperation(
  node: Resource,
  command: DbtFileOperation['command']
): boolean {
  if (!node.originalFilePath) return false;
  if (command === 'source freshness')
    return (
      node.resourceType === 'source' &&
      node.freshnessEnabled === true &&
      node.sourceLocation !== undefined
    );
  return node.resourceType === 'model' && node.materialized !== 'ephemeral';
}

function buildClosure(nodes: readonly GenericGraphNodeV1[], root: string): GenericGraphNodeV1[] {
  const models = nodes.filter((n) => n.stepKind === KNOWN_STEP_KINDS.DBT_MODEL);
  const known = new Map(models.map((n) => [n.nodeId, n]));
  const included = new Set([root]);
  for (const id of included) {
    for (const parent of known.get(id)?.dependsOn ?? [])
      if (known.has(parent)) included.add(parent);
  }
  return models
    .filter((n) => included.has(n.nodeId))
    .map((n) => ({
      ...n,
      stepKind: operationKinds.build,
      dependsOn: n.dependsOn.filter((id) => included.has(id)),
    }));
}

export function projectDbtFileOperation(
  resources: readonly Resource[],
  nodes: readonly GenericGraphNodeV1[],
  operation: DbtFileOperation
): GenericGraphNodeV1[] {
  const target = resources.find((node) => node.uniqueId === operation.resourceId);
  if (!target || !canTargetDbtFileOperation(target, operation.command)) return [];
  if (operation.command === 'build') return buildClosure(nodes, target.uniqueId);
  return [
    {
      nodeId: target.uniqueId,
      stepKind: operationKinds[operation.command],
      dependsOn: [],
      metadata: {
        displayName: target.name,
        tags: { kind: `dbt:${target.resourceType}`, pluginId: 'dbt', role: 'check' },
      },
    },
  ];
}
