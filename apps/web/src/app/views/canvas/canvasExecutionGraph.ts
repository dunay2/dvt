/** Owned concern: evaluate the exact Canvas execution graph once per graph/scope identity. */
import type { CanvasExecutionStrategy } from '../../plugins/canvasExecutionStrategyContracts';
import type { CanonicalEdge, CanonicalNode } from '../../types/canonical';
import type { CanvasExecutionSelectionIntent } from '../../types/canvasExecutionSelection';
import { buildCanvasDbtExecutionProjection } from './canvasDbtExecutionProjection';
import {
  buildProtectedDvtPreviewProjection,
  type CanvasOutputReview,
} from './canvasDvtPreviewProjection';
import type { ObjectFilePostgresExecutionScope } from './objectFilePostgresAuthoringModel';
import type { CanvasExecutableGraphFailure } from './canvasPlanReadiness';

const DBT_COMPATIBLE_PREVIEW_STRATEGY = {
  kind: 'planner_generic_preview',
  previewProfile: 'planner-generic-v1',
  sourceFamily: 'dbt',
} as const satisfies CanvasExecutionStrategy;

export type CanvasExecutionGraphArgs = Readonly<{
  graphDraftCanvasId: string | null;
  registeredStrategy: CanvasExecutionStrategy | null;
  canonicalNodes: CanonicalNode[];
  canonicalEdges: CanonicalEdge[];
  selectionIntent: CanvasExecutionSelectionIntent;
  workspaceNodeIds: string[];
  publicationRequirements?: import('./canvasRequirementPolicy').FlowRequirements;
  executionScope?: ObjectFilePostgresExecutionScope;
}>;

export type CanvasExecutionGraphEvaluation = Readonly<{
  executionStrategy: CanvasExecutionStrategy | null;
  executionAvailable: boolean;
  canPlanGraph: boolean;
  failure: CanvasExecutableGraphFailure | null;
  draftSignature: string | null;
  selectedNodeIds: readonly string[];
  outputReview?: CanvasOutputReview;
}>;

function resolveExecutionProjection(args: CanvasExecutionGraphArgs) {
  const executionStrategy = args.registeredStrategy;
  switch (executionStrategy?.kind) {
    case 'planner_generic_preview':
    case 'dbt_project_file_preview':
      return {
        executionStrategy,
        projection: buildCanvasDbtExecutionProjection({ ...args, strategy: executionStrategy }),
      };
    case 'dvt_protected_preview': {
      const projection = buildProtectedDvtPreviewProjection({
        ...args,
        canvasId: args.graphDraftCanvasId,
      });
      if (projection.ok || 'review' in projection) return { executionStrategy, projection };
      const dbt = buildCanvasDbtExecutionProjection({
        ...args,
        strategy: DBT_COMPATIBLE_PREVIEW_STRATEGY,
      });
      return dbt.ok
        ? { executionStrategy: DBT_COMPATIBLE_PREVIEW_STRATEGY, projection: dbt }
        : { executionStrategy, projection };
    }
    default:
      return { executionStrategy, projection: null };
  }
}

function projectionFailure(
  { executionStrategy, projection }: ReturnType<typeof resolveExecutionProjection>,
  canvasId: string | null
): CanvasExecutableGraphFailure | null {
  if (projection == null) return null;
  if (executionStrategy?.kind !== 'dbt_project_file_preview' && canvasId == null) {
    return { cause: 'graph_authority_unavailable' };
  }
  return projection.ok ? null : projection;
}

function selectedScope(projection: ReturnType<typeof resolveExecutionProjection>['projection']) {
  if (!projection?.ok)
    return {
      selectedNodeIds: [],
      ...(projection && 'review' in projection && projection.review
        ? { outputReview: projection.review }
        : {}),
    };
  return {
    selectedNodeIds: projection.selection.nodeIds,
    ...('review' in projection ? { outputReview: projection.review } : {}),
  };
}

export function evaluateCanvasExecutionGraph(
  args: CanvasExecutionGraphArgs
): CanvasExecutionGraphEvaluation {
  const resolved = resolveExecutionProjection(args);
  const { executionStrategy, projection } = resolved;
  const failure = projectionFailure(resolved, args.graphDraftCanvasId);
  const valid = projection?.ok ? projection : null;
  return {
    executionStrategy,
    executionAvailable: projection != null,
    canPlanGraph: valid != null && failure == null,
    failure,
    draftSignature: failure == null ? (valid?.draftSignature ?? null) : null,
    ...selectedScope(projection),
  };
}
