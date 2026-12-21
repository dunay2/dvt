/** Owned concern: project authored dbt canvas state into planner-generic-v1 graph source. */
import type { ExecutionSelection, GenericGraphSourceV1, GenericGraphNodeV1 } from '@dvt/contracts';
import {
  DBT_STEP_SELECTOR_CUSTOM_KEY,
  OBJECT_FILE_POSTGRES_DBT_BRIDGE_CUSTOM_KEY,
  parseExecutionSelection,
} from '@dvt/contracts';

import type { CanonicalEdge, CanonicalNode } from '../../types/canonical';
import {
  buildDbtExecutionScopeGraph,
  resolveDbtExecutableStepKind,
  resolveDbtExecutionScope,
} from './dbtExecutionScopePolicy';
import { createDbtNodeAuthoringMetadata, isDbtCompatibleModel } from './canvasDbtAuthoringModel';
import {
  isObjectFilePostgresNode,
  projectObjectFilePostgresStepTypeConfig,
  type ObjectFilePostgresExecutionScope,
} from './objectFilePostgresAuthoringModel';
import type { CanvasExecutionSelectionIntent } from '../../types/canvasExecutionSelection';
import {
  indexDbtOrigins,
  dbtModelReferenceName,
  validateDbtRelationNames,
} from './canvasDbtRelationCatalog';
import { projectDbtTestArtifact } from './canvasDbtTestArtifactProjection';
import {
  isHttpJsonArtifactNode,
  projectHttpJsonArtifactStepTypeConfig,
} from './httpJsonArtifactAuthoringModel';

export type DbtPlannerGraphSourceResult =
  | Readonly<{
      ok: true;
      graphSource: GenericGraphSourceV1;
      selection: ExecutionSelection;
    }>
  | Readonly<{
      ok: false;
      message: string;
    }>;

function resolveScopedNodeIds(
  nodes: readonly CanonicalNode[],
  scopedNodeIds: readonly string[]
): Set<string> {
  return scopedNodeIds.length > 0 ? new Set(scopedNodeIds) : new Set(nodes.map((node) => node.id));
}

export function resolveDbtExecutionScopeNodeIds(args: {
  nodes: readonly CanonicalNode[];
  edges: readonly CanonicalEdge[];
  selectionIntent: CanvasExecutionSelectionIntent;
  workspaceNodeIds: readonly string[];
}) {
  const { executableNodeIds, dependencyIdsByNodeId } = buildDbtExecutionScopeGraph({
    nodes: args.nodes,
    edges: args.edges,
    workspaceNodeIds: args.workspaceNodeIds,
  });

  return resolveDbtExecutionScope({
    selectionIntent: args.selectionIntent,
    workspaceNodeIds: args.workspaceNodeIds,
    executableNodeIds,
    dependencyIdsByNodeId,
  });
}

function resolveExecutableDbtNodes(args: {
  nodes: readonly CanonicalNode[];
  scopedNodeIds: readonly string[];
}): CanonicalNode[] {
  const scopedNodeIdSet = resolveScopedNodeIds(args.nodes, args.scopedNodeIds);
  return args.nodes.filter(
    (node) => scopedNodeIdSet.has(node.id) && resolveDbtExecutableStepKind(node) !== null
  );
}

type StepInput = Readonly<{
  node: CanonicalNode;
  nodes: readonly CanonicalNode[];
  edges: readonly CanonicalEdge[];
  executionScope: ObjectFilePostgresExecutionScope | undefined;
  usesObjectFilePostgresStaging: boolean;
}>;

type StepConfig =
  | Readonly<{ ok: true; stepTypeConfig?: GenericGraphNodeV1['stepTypeConfig'] }>
  | Readonly<{ ok: false; message: string }>;

function selectorConfig(selector: string, staging: boolean): StepConfig {
  return {
    ok: true,
    stepTypeConfig: {
      custom: {
        ...(staging ? { [OBJECT_FILE_POSTGRES_DBT_BRIDGE_CUSTOM_KEY]: { version: 'v1' } } : {}),
        [DBT_STEP_SELECTOR_CUSTOM_KEY]: { version: 'v1', selector },
      },
    },
  };
}

function projectStepConfig(
  args: StepInput,
  stepKind: NonNullable<ReturnType<typeof resolveDbtExecutableStepKind>>
): StepConfig {
  const { node, executionScope, usesObjectFilePostgresStaging } = args;
  if (isObjectFilePostgresNode(node))
    return projectObjectFilePostgresStepTypeConfig({ node, executionScope });
  if (isHttpJsonArtifactNode(node))
    return projectHttpJsonArtifactStepTypeConfig({ node, executionScope });
  if (stepKind === 'DBT_TEST') {
    const test = projectDbtTestArtifact({ testNode: node, nodes: args.nodes, edges: args.edges });
    if (!test.ok) return test;
    return selectorConfig(test.artifact.selector, usesObjectFilePostgresStaging);
  }
  return selectorConfig(dbtModelReferenceName(node), usesObjectFilePostgresStaging);
}

type GenericGraphNodeProjection =
  Readonly<{ ok: true; node: GenericGraphNodeV1 }> | Readonly<{ ok: false; message: string }>;

function buildGenericGraphNode(
  args: StepInput &
    Readonly<{
      dependsOn: readonly string[];
      originFor: ReturnType<typeof indexDbtOrigins>;
    }>
): GenericGraphNodeProjection {
  const { node, dependsOn, originFor } = args;
  const stepKind = resolveDbtExecutableStepKind(node);
  if (!stepKind) return { ok: false, message: `Node ${node.id} is not executable.` };
  const config = projectStepConfig(args, stepKind);
  if (!config.ok) return config;
  const origin = isDbtCompatibleModel(node)
    ? originFor(node, createDbtNodeAuthoringMetadata(node).selectedSourceId).selected
    : undefined;
  return {
    ok: true,
    node: {
      nodeId: node.id,
      stepKind,
      dependsOn: [...dependsOn],
      ...(config.stepTypeConfig ? { stepTypeConfig: config.stepTypeConfig } : {}),
      metadata: {
        displayName: node.name,
        ...(origin ? { sourceRef: origin.id } : {}),
        tags: { kind: node.kind, pluginId: node.pluginId, role: node.role },
      },
    },
  };
}

export function buildDbtPlannerGraphSource(args: {
  nodes: readonly CanonicalNode[];
  edges: readonly CanonicalEdge[];
  scopedNodeIds: readonly string[];
  executionScope?: ObjectFilePostgresExecutionScope;
}): DbtPlannerGraphSourceResult {
  const executableNodes = resolveExecutableDbtNodes({
    nodes: args.nodes,
    scopedNodeIds: args.scopedNodeIds,
  });

  if (executableNodes.length === 0) {
    return {
      ok: false,
      message: 'DBT plan requires at least one model, test, or snapshot node.',
    };
  }

  const invalid = validateDbtRelationNames(executableNodes);
  if (invalid) return { ok: false, message: invalid };
  const originFor = indexDbtOrigins(args);
  const { dependencyIdsByNodeId } = buildDbtExecutionScopeGraph({
    nodes: executableNodes,
    edges: args.edges,
    workspaceNodeIds: executableNodes.map((node) => node.id),
  });
  const usesObjectFilePostgresStaging = executableNodes.some(isObjectFilePostgresNode);
  const graphNodeProjections = executableNodes.map((node) =>
    buildGenericGraphNode({
      node,
      nodes: args.nodes,
      edges: args.edges,
      originFor,
      dependsOn: dependencyIdsByNodeId.get(node.id) ?? [],
      executionScope: args.executionScope,
      usesObjectFilePostgresStaging,
    })
  );
  const rejectedProjection = graphNodeProjections.find((projection) => !projection.ok);
  if (rejectedProjection?.ok === false) {
    return rejectedProjection;
  }
  const graphNodes = graphNodeProjections.flatMap((projection) =>
    projection.ok ? [projection.node] : []
  );
  const selection = parseExecutionSelection({
    mode: 'explicit',
    nodeIds: graphNodes.map((node) => node.nodeId),
  });
  const graphSource: GenericGraphSourceV1 = {
    kind: 'generic-graph-v1',
    sourceFamily: 'dbt',
    sourceVersion: '1.0',
    nodes: graphNodes,
  };

  return {
    ok: true,
    graphSource,
    selection,
  };
}
