/** Owned concern: project a governed canvas DBT test into executable artifact semantics. */
import type { CanonicalEdge, CanonicalNode } from '../../types/canonical';
import {
  createDbtTestAuthoringMetadata,
  type DbtTestSeverity,
  type DbtTestType,
  validateDbtTestAuthoringMetadata,
} from './canvasDbtTestAuthoringModel';
import { normalizeDbtIdentifier } from '../../plugins/dbt/dbtIdentifier';
import { dbtModelReferenceName, selectConnectedDbtResource } from './canvasDbtRelationCatalog';
import { resolveConnectedDbtTestTargets } from './canvasDbtTestTargetPolicy';

export type DbtTestArtifactProjection = Readonly<{
  testNodeId: string;
  targetModelId: string;
  modelName: string;
  columnName: string;
  testType: DbtTestType;
  severity: DbtTestSeverity;
  selector: string;
}>;

export type DbtTestArtifactProjectionResult =
  | Readonly<{ ok: true; artifact: DbtTestArtifactProjection }>
  | Readonly<{ ok: false; message: string }>;

export function projectDbtTestArtifact(args: {
  testNode: CanonicalNode;
  nodes: readonly CanonicalNode[];
  edges: readonly CanonicalEdge[];
}): DbtTestArtifactProjectionResult {
  if (args.testNode.pluginId !== 'dbt' || args.testNode.kind !== 'dbt:test') {
    return { ok: false, message: `Node "${args.testNode.name}" is not a DBT test.` };
  }

  const metadata = createDbtTestAuthoringMetadata(args.testNode);
  const connectedModels = resolveConnectedDbtTestTargets({
    testNodeId: args.testNode.id,
    nodes: args.nodes,
    edges: args.edges,
  });
  const configuredTargetId = metadata.targetModelId.trim();
  const targetModel = selectConnectedDbtResource(connectedModels, configuredTargetId);
  if (!targetModel) {
    const reason = configuredTargetId
      ? 'targets a model that is not connected.'
      : 'requires exactly one connected target model.';
    return { ok: false, message: `DBT test "${args.testNode.name}" ${reason}` };
  }

  const errors = validateDbtTestAuthoringMetadata({
    ...metadata,
    targetModelId: targetModel.id,
  });
  if (errors.targetColumn) {
    return {
      ok: false,
      message: `DBT test "${args.testNode.name}" requires a valid target column.`,
    };
  }
  if (errors.testType) {
    return {
      ok: false,
      message: `DBT test "${args.testNode.name}" uses an unsupported validation rule.`,
    };
  }
  if (errors.severity) {
    return {
      ok: false,
      message: `DBT test "${args.testNode.name}" uses an unsupported severity.`,
    };
  }

  return {
    ok: true,
    artifact: {
      testNodeId: args.testNode.id,
      targetModelId: targetModel.id,
      modelName: dbtModelReferenceName(targetModel),
      columnName: metadata.targetColumn.trim(),
      testType: metadata.testType as DbtTestType,
      severity: metadata.severity as DbtTestSeverity,
      selector: normalizeDbtIdentifier(args.testNode.id, 'dbt_test'),
    },
  };
}
