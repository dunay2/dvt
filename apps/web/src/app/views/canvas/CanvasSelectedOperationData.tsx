/** Show the active operation and delegate every action to the same sample owner as its card. */
import { Play } from 'lucide-react';
import { Button } from '../../components/ui/button';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { resolveCanvasViewCopy } from './canvasCopyCatalog';
import { resolveCanvasRelationalNodeCopy } from './canvasRelationalNodePresentation';
import { useCanvasRelationalOperationExecution } from './useCanvasRelationalOperationExecution';
import { CanvasModelDataPanel } from './CanvasModelDataPanel';
import type { OperationSelection } from './canvasOperationSample';
import type { CanvasRelationalTreeNode } from './canvasRelationalTreeProjection';
import type { CanvasSemanticEditorCopy } from './canvasSemanticEditorCopy';
import type { useCanvasModelDataQuery } from './useCanvasModelDataQuery';

type DataQuery = ReturnType<typeof useCanvasModelDataQuery>;

type PanelProps = Readonly<{
  selection: OperationSelection;
  data: (DataQuery & { stale: boolean }) | null;
  copy: CanvasSemanticEditorCopy;
}>;

export function CanvasSelectedOperationData(props: PanelProps): JSX.Element | null {
  const { node, pendingId, modelName } = props.selection;
  if (pendingId != null)
    return (
      <aside
        className="canvas-operation-data-preview p-3 text-sm"
        role="status"
        data-slot="canvas-operation-data-pending"
        data-relation-id={pendingId}
      >
        {modelName} · {props.copy.operationPreviewUnapplied}
      </aside>
    );
  return node?.relationId != null ? <SelectedOperation {...props} node={node} /> : null;
}

function SelectedOperation({
  node,
  selection: { modelName, ordinal },
  data,
  copy,
}: PanelProps & Readonly<{ node: CanvasRelationalTreeNode }>): JSX.Element {
  const language = useApplicationLanguageStore((state) => state.language);
  const { title } = resolveCanvasRelationalNodeCopy(node, resolveCanvasViewCopy(language));
  const name = [title, '#' + ordinal, modelName].join(' · ');
  const action = useCanvasRelationalOperationExecution(node);
  return (
    <aside
      className="canvas-operation-data-preview"
      data-slot={data ? 'canvas-operation-data-preview' : 'canvas-operation-data-selection'}
      data-relation-id={node.relationId}
      aria-label={name}
    >
      {data ? (
        <CanvasModelDataPanel
          data={data}
          actions={{ load: data.load }}
          nodeName={name}
          compact
          copy={copy}
        />
      ) : (
        <div className="flex flex-wrap items-center gap-3 p-3 text-sm">
          <span className="min-w-0 break-words" role="status">
            {name}
          </span>
          {action && (
            <Button
              data-slot="canvas-selected-operation-sample"
              size="sm"
              variant="outline"
              disabled={action.disabled}
              onClick={action.onExecute}
              title={action.title}
              aria-label={action.label + ' · ' + name}
            >
              <Play aria-hidden="true" className="size-3" />
              {action.label}
            </Button>
          )}
          {action?.disabled && <span className="text-(--text-muted)">{action.title}</span>}
        </div>
      )}
    </aside>
  );
}
