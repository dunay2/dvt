/** Render the node-workbench header and container using its coordinated view state. */
import { CircleHelp, Pencil, X } from 'lucide-react';

import {
  inspectorStatusDotClasses,
  inspectorVisualClasses,
} from '../../components/inspector/inspectorVisualTokens';
import { Button } from '../../components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '../../components/ui/tooltip';
import { cn } from '../../components/ui/utils';
import { SourceNodeWorkbenchHeaderIdentity } from './SourceNodeWorkbenchHeaderIdentity';
import { CanvasNodeWorkbenchSections } from './CanvasNodeWorkbenchSections';
import styles from './CanvasNodeWorkbenchPanel.module.css';
import { CanvasModelIdentityField } from './CanvasModelIdentityField';
import {
  useCanvasNodeWorkbenchController,
  type CanvasNodeWorkbenchPanelProps,
} from './useCanvasNodeWorkbenchController';

export type { CanvasNodeWorkbenchPanelProps } from './useCanvasNodeWorkbenchController';

function WorkbenchIdentity({
  panel,
  controller,
}: Readonly<{
  panel: CanvasNodeWorkbenchPanelProps;
  controller: ReturnType<typeof useCanvasNodeWorkbenchController>;
}>): JSX.Element {
  const { node } = controller;
  const identityControl = (
    <CanvasModelIdentityField
      node={node}
      nodes={panel.nodes}
      edges={panel.edges}
      authoring={panel.authoring}
      draftController={controller.draftController}
      presentation="icon"
    />
  );
  const dotClass = inspectorStatusDotClasses[node.status] ?? inspectorStatusDotClasses.idle;
  return (
    <div className={cn(styles.identity, 'min-w-0 flex-[1_1_12rem]')}>
      {node.kind === 'dvt:source' ? (
        <SourceNodeWorkbenchHeaderIdentity
          node={node}
          identityControl={identityControl}
          kindLabel={controller.kindLabel}
        />
      ) : (
        <div className={cn(styles.summary, 'flex min-w-0 items-center gap-2')}>
          {identityControl}
          <div
            data-slot="canvas-node-workbench-status"
            className={cn('size-2 shrink-0 rounded-full', dotClass)}
          />
          <h2
            title={node.name}
            className={cn(
              styles.title,
              'line-clamp-2 [overflow-wrap:anywhere]',
              inspectorVisualClasses.contextPanelTitle
            )}
          >
            {node.name}
          </h2>
          <span
            data-slot="canvas-node-workbench-kind"
            className={cn(
              styles.kind,
              'shrink-0 font-mono',
              inspectorVisualClasses.contextPanelSubtitle
            )}
          >
            {controller.kindLabel}
          </span>
        </div>
      )}
    </div>
  );
}

export function CanvasNodeWorkbenchPanel(props: CanvasNodeWorkbenchPanelProps): JSX.Element {
  const controller = useCanvasNodeWorkbenchController(props);
  const { copy, semanticEditorCopy, semanticDvtTransform, containsCanonicalCodeOutput } =
    controller;
  const { onClose, onOpenSemanticEditor } = props;
  return (
    <div
      data-slot="canvas-node-workbench-panel"
      className={cn(styles.frame, 'flex h-full min-h-0 min-w-0 w-full flex-col')}
    >
      <div
        className={cn(
          styles.header,
          inspectorVisualClasses.contextPanelHeaderRow,
          'flex-wrap gap-y-1 py-2'
        )}
      >
        <WorkbenchIdentity panel={props} controller={controller} />
        <div
          data-slot="canvas-node-workbench-header-actions"
          className="ml-auto flex shrink-0 items-center gap-0"
        >
          {semanticDvtTransform && onOpenSemanticEditor != null ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className={inspectorVisualClasses.contextPanelIconButton}
                  data-slot="canvas-open-semantic-editor"
                  aria-label={semanticEditorCopy.openEditorAction}
                  onClick={onOpenSemanticEditor}
                >
                  <Pencil className="size-4" aria-hidden="true" />
                  <span className="sr-only">{semanticEditorCopy.openEditorAction}</span>
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom">{semanticEditorCopy.openEditorAction}</TooltipContent>
            </Tooltip>
          ) : null}
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className={inspectorVisualClasses.contextPanelIconButton}
                data-slot="canvas-node-workbench-help"
                aria-label={copy.inspectorEditablePropertiesTitle}
              >
                <CircleHelp className="size-4" aria-hidden="true" />
                <span className="sr-only">{copy.inspectorEditablePropertiesTitle}</span>
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom" className="max-w-72">
              {copy.inspectorEditablePropertiesDescription}
            </TooltipContent>
          </Tooltip>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className={inspectorVisualClasses.contextPanelIconButton}
            data-slot="canvas-node-workbench-close"
            aria-label={copy.nodeWorkbenchCloseLabel}
            onClick={onClose}
          >
            <X className="size-4" aria-hidden="true" />
            <span className="sr-only">{copy.nodeWorkbenchCloseLabel}</span>
          </Button>
        </div>
      </div>

      <div
        data-slot={
          containsCanonicalCodeOutput
            ? 'canvas-node-workbench-contained-body'
            : 'canvas-node-workbench-scroll-body'
        }
        className={
          containsCanonicalCodeOutput
            ? 'min-h-0 min-w-0 flex-1 overflow-hidden'
            : inspectorVisualClasses.contextPanelScrollBody
        }
      >
        <div
          className={
            containsCanonicalCodeOutput
              ? cn(styles.document, 'h-full min-h-0 p-3')
              : 'space-y-4 p-3'
          }
        >
          <CanvasNodeWorkbenchSections {...props} controller={controller} />
        </div>
      </div>
    </div>
  );
}
