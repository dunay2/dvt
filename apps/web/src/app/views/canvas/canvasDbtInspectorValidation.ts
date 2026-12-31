/** Validate dbt properties and test targets against the same connected origin policy. */
import type { CanonicalEdge, CanonicalNode } from '../../types/canonical';
import type {
  CanvasInspectorNodeDraft,
  CanvasInspectorNodeDraftErrors,
} from './canvasInspectorAuthoring.types';
import {
  isDbtCompatibleModel,
  admitDbtOrigin,
  selectConnectedDbtResource,
  isValidDbtModelName,
} from './canvasDbtRelationCatalog';
import { validateDbtTestAuthoringMetadata } from './canvasDbtTestAuthoringModel';
import {
  readEffectiveDbtModelColumnNames,
  resolveConnectedDbtTestTargets,
} from './canvasDbtTestTargetPolicy';

type Selection = Readonly<{
  node: CanonicalNode;
  nodes: readonly CanonicalNode[];
  edges: readonly CanonicalEdge[];
}>;

function isOriginRequired(context: Selection | undefined, selected: string): boolean {
  if (!context || !isDbtCompatibleModel(context.node)) return false;
  return !admitDbtOrigin(context, context.node, selected);
}

function checkProperties(dbt: NonNullable<CanvasInspectorNodeDraft['dbt']>, context?: Selection) {
  const errors: NonNullable<CanvasInspectorNodeDraftErrors['dbt']> = {};
  if (!dbt.packageName.trim()) errors.packageName = 'dbt_package_required';
  if (!isValidDbtModelName(dbt.modelName)) errors.modelName = 'dbt_model_name_invalid';
  if (!dbt.sourceName.trim()) errors.sourceName = 'dbt_source_required';
  if (!dbt.schemaName.trim()) errors.schemaName = 'dbt_schema_required';
  if (!dbt.tableName.trim()) errors.tableName = 'dbt_table_required';
  if (!['view', 'table', 'incremental', 'ephemeral'].includes(dbt.materialized))
    errors.materialized = 'dbt_materialization_invalid';
  if (isOriginRequired(context, dbt.selectedSourceId))
    errors.selectedSourceId = 'dbt_source_required';
  return errors;
}

type TestProperties = NonNullable<CanvasInspectorNodeDraft['dbtTest']>;

function checkTestProperties(test: TestProperties, context?: Selection) {
  const errors = validateDbtTestAuthoringMetadata(test);
  if (!context || errors.targetModelId) return errors;
  const { node, nodes, edges } = context;
  if (node.pluginId !== 'dbt' || node.kind !== 'dbt:test') return errors;
  const candidates = resolveConnectedDbtTestTargets({ testNodeId: node.id, nodes, edges });
  const target = selectConnectedDbtResource(candidates, test.targetModelId);
  if (!target) return { ...errors, targetModelId: 'dbt_test_target_required' as const };
  if (errors.targetColumn) return errors;
  const fields = readEffectiveDbtModelColumnNames({ node: target, nodes, edges });
  if (!fields.includes(test.targetColumn.trim()))
    errors.targetColumn = 'dbt_test_column_not_declared';
  return errors;
}

export function validateDbtInspectorSelection(
  draft: CanvasInspectorNodeDraft,
  context?: Selection
): CanvasInspectorNodeDraftErrors | undefined {
  const dbt = draft.dbt && checkProperties(draft.dbt, context);
  const dbtTest = draft.dbtTest && checkTestProperties(draft.dbtTest, context);
  if (dbt && Object.keys(dbt).length) return { dbt };
  if (dbtTest && Object.keys(dbtTest).length) return { dbtTest };
  return undefined;
}
