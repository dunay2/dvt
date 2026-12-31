/** Owned concern: present the active authoring or inspection view of one Model. */
import { CanvasModelInputProvider, CanvasModelInspectorDock } from './CanvasModelInspectorDock';
import type { CanonicalEdge, CanonicalNode } from '../../types/canonical';
import type {
  CanvasRelationalTreeAuthoringContract,
  CanvasRelationalTreeWorkbenchCopy,
} from './canvasRelationalTreeWorkbench.types';
import type { useCanvasRelationalTreeWorkbenchModel } from './useCanvasRelationalTreeWorkbenchModel';
import { CanvasJoinTypeChangeProvider } from './CanvasJoinTypeChangeContext';
import { CanvasRelationalTreeAuthoring } from './CanvasRelationalTreeAuthoring';
import { CanvasPendingJoinDiagnostics } from './CanvasPendingJoinDiagnostics';
import { projectCanvasRelationalTreeAuthoringView } from './canvasRelationalTreeAuthoringView';
import { CanvasRelationalTreeInspection } from './CanvasRelationalTreeInspection';
import type { CanvasModelOutputInspectorState } from './useModelOutputSelection';
import { CanvasRelationalFieldSelectionProvider } from './CanvasRelationalFieldSelectionProvider';
import { CanvasRelationalOperationMenuProvider } from './operation-menu/CanvasRelationalOperationMenuContext';
import type { CanvasTransformSqlQueryBinding } from '../../ports/canvasTransformSql';
import type { CanvasRelationalTreeSqlInspection } from './canvasRelationalTreeSessionActionsModel';

type CanvasRelationalTreeContentProps = Readonly<{
  codeProjection?: CanvasTransformSqlQueryBinding;
  sqlInspection: CanvasRelationalTreeSqlInspection;
  model: ReturnType<typeof useCanvasRelationalTreeWorkbenchModel>;
  authoring?: CanvasRelationalTreeAuthoringContract;
  transformNode: CanonicalNode;
  nodes: readonly CanonicalNode[];
  edges: readonly CanonicalEdge[];
  copy: CanvasRelationalTreeWorkbenchCopy;
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
  onPendingConditionChange: (pending: boolean) => void;
  pendingCondition: boolean;
  onSelectRelation: (relationId: string | null) => void;
  modelOutput: CanvasModelOutputInspectorState;
}>;

export function CanvasRelationalTreeContent(props: CanvasRelationalTreeContentProps): JSX.Element {
  const authoringView = projectCanvasRelationalTreeAuthoringView(props, props.onSelectRelation);
  const enabled = props.model.authoringAvailable && !props.pendingCondition;
  return (
    <CanvasModelInputProvider inspection={props}>
      <CanvasRelationalFieldSelectionProvider
        enabled={enabled}
        onChange={props.model.session.setJoinDraft}
        onConnect={props.model.session.staged.connectField}
      >
        <CanvasRelationalOperationMenuProvider
          enabled={enabled}
          label={props.copy.relationalTreeCanvasLabel}
        >
          <CanvasJoinTypeChangeProvider enabled={enabled} view={authoringView}>
            <CanvasRelationalTreeContentView {...props} authoringView={authoringView} />
          </CanvasJoinTypeChangeProvider>
        </CanvasRelationalOperationMenuProvider>
      </CanvasRelationalFieldSelectionProvider>
    </CanvasModelInputProvider>
  );
}

function CanvasRelationalTreeContentView(
  props: CanvasRelationalTreeContentProps & {
    authoringView: ReturnType<typeof projectCanvasRelationalTreeAuthoringView>;
  }
): JSX.Element {
  const { model } = props;
  const showsDraft = model.projection == null || model.session.active;
  if (model.authoringAvailable && showsDraft) {
    return (
      <CanvasPendingJoinDiagnostics data={props.authoringView.data}>
        <CanvasRelationalTreeAuthoring
          {...props.authoringView}
          onPendingConditionChange={props.onPendingConditionChange}
          expanded={props.expanded}
          onExpandedChange={props.onExpandedChange}
          modelOutput={props.modelOutput}
          codeProjection={props.codeProjection}
          sqlInspection={props.sqlInspection}
          copy={props.copy}
          sourceOutputFieldsByRelationId={model.sourceOutputFieldsByRelationId}
        />
      </CanvasPendingJoinDiagnostics>
    );
  }
  if (model.projection == null || model.session.restorationUnavailable)
    return (
      <div className="flex h-full min-w-0">
        <section
          data-slot="canvas-relational-tree-unavailable"
          className="grid flex-1 place-items-center p-6 text-center text-sm text-(--text-muted)"
        >
          {model.unavailableMessage}
        </section>
        <CanvasModelInspectorDock projection={null} />
      </div>
    );
  return <CanvasRelationalTreeInspection {...props} />;
}
