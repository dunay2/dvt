/**
 * Owned concern: compose the inspector and route its user actions to presentation state.
 * @baseline ADR-0064: relation identity survives an accepted authoring change.
 * @decision The header and panels consume the current inspector presentation.
 * @consequence Edit, Apply and Cancel retain the tab without persisting it in the document.
 * @version 1.1.0
 */
import { Pencil, X } from 'lucide-react';
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import {
  resolveCanvasRelationalOperationPresentation,
  type CanvasPresentationOperation,
} from './canvasRelationalOperationPresentation';
import { resolveCanvasViewCopy } from './canvasCopyCatalog';
import { inspectorVisualClasses } from '../../components/inspector/inspectorVisualTokens';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import {
  resolveCanvasSemanticEditorCopy,
  type CanvasSemanticEditorCopy,
} from './canvasSemanticEditorCopy';
import { CanvasOperationInspectorPanels } from './CanvasOperationInspectorPanels';
import {
  CanvasOperationExpressionHost,
  CanvasOutputPresentation,
  useInspectorPresentation,
} from './canvasOperationInspectorPresentation';

type FrameProps = Readonly<{
  operation: CanvasPresentationOperation;
  children: ReactNode;
  output?: ReactNode;
  sqlOutput?: ReactNode;
  draftSql?: boolean;
  hidden?: boolean;
  onClose: () => void;
  relationId?: string | null;
  hasExpression?: boolean;
  readOnly?: boolean;
  restriction?: keyof CanvasSemanticEditorCopy['operatorRestrictions'];
  label?: string;
  initialTab?: 'properties' | 'output';
  onEdit?: () => void;
  editing?: boolean;
  dataSlot?: string;
}>;

function InspectorHeader({
  icon: Icon,
  editing,
  title,
  copy,
  onEdit,
  onClose,
}: Readonly<{
  icon: ReturnType<typeof resolveCanvasRelationalOperationPresentation>['icon'];
  editing: boolean;
  title: string;
  copy: CanvasSemanticEditorCopy;
  onEdit?: () => void;
  onClose: () => void;
}>) {
  return (
    <header className="flex h-9 shrink-0 items-center gap-2 border-b border-(--border-subtle) bg-(--surface-panel) px-3">
      <Icon className="size-4 text-(--status-info)" />
      <h3 className="text-xs font-semibold">{title}</h3>
      {onEdit == null ? null : (
        <button
          type="button"
          data-slot="canvas-relational-edit"
          aria-pressed={editing}
          onClick={onEdit}
          className="ml-auto flex items-center gap-1 rounded px-2 py-1 text-xs hover:bg-(--surface-selected)"
        >
          <Pencil aria-hidden="true" className="size-3" />
          {copy.edit}
        </button>
      )}
      <button
        type="button"
        data-slot="canvas-relational-collapse"
        aria-label={copy.collapse}
        title={copy.collapse}
        onMouseDown={editing ? (event) => event.preventDefault() : undefined}
        onClick={onClose}
        className="ml-auto grid size-7 place-items-center rounded hover:bg-(--surface-selected)"
      >
        <X aria-hidden="true" className="size-4" />
      </button>
    </header>
  );
}

function resolveActiveTab(
  tab: string,
  panels: Readonly<Record<'tree' | 'output' | 'sql', boolean>>
) {
  return panels[tab as keyof typeof panels] === false ? 'properties' : tab;
}

function isOutputTab(tab: string) {
  return tab === 'output' || tab === 'sql';
}

export function CanvasRelationalTreeEditorFrame({
  operation,
  children,
  output,
  sqlOutput,
  draftSql = false,
  hidden = false,
  onClose,
  relationId,
  hasExpression = true,
  readOnly = false,
  restriction,
  label,
  initialTab = 'properties',
  onEdit,
  editing = !readOnly,
  dataSlot = 'canvas-relational-tree-inline-editor',
}: FrameProps): JSX.Element {
  const language = useApplicationLanguageStore((state) => state.language);
  const copy = resolveCanvasSemanticEditorCopy(language);
  const viewCopy = resolveCanvasViewCopy(language);
  const presentation = resolveCanvasRelationalOperationPresentation(operation);
  const title = label ?? viewCopy[presentation.labelKey];
  const [inspector, updateInspector, active] = useInspectorPresentation(relationId);
  const hasSql = sqlOutput != null || draftSql;
  const tab = resolveActiveTab(inspector.tab ?? initialTab, {
    tree: hasExpression,
    output: output != null,
    sql: hasSql,
  });
  const selectedOnly = inspector.selectedOnly ?? false;
  const setTab = useCallback((next: string) => updateInspector({ tab: next }), [updateInspector]);
  const outputPresentation = useMemo(
    () => ({ editing, showExcluded: editing && !selectedOnly, active: active && isOutputTab(tab) }),
    [editing, selectedOnly, active, tab]
  );
  const [expressionHost, setExpressionHost] = useState<HTMLDivElement | null>(null);
  const expressionContext = useMemo(
    () => ({ host: expressionHost, openProperties: () => setTab('properties') }),
    [expressionHost, setTab]
  );
  const startEditing = () => {
    updateInspector({ selectedOnly: false, tab });
    onEdit?.();
  };
  const close = () => {
    updateInspector({ editing: false, selectedOnly: false });
    onClose();
  };
  return (
    <section
      data-slot={dataSlot}
      data-canvas-inspector="true"
      data-relation-id={relationId ?? undefined}
      aria-label={title}
      hidden={hidden}
      className={`${inspectorVisualClasses.inspectorForm} canvas-operation-properties ${hidden ? 'hidden' : 'flex'} min-h-0 min-w-0 shrink-0 flex-col overflow-hidden border-l border-(--border-subtle) bg-(--surface-panel)`}
    >
      <InspectorHeader
        icon={presentation.icon}
        title={title}
        editing={editing}
        copy={copy}
        onEdit={onEdit == null ? undefined : startEditing}
        onClose={close}
      />
      <CanvasOutputPresentation.Provider value={outputPresentation}>
        <CanvasOperationExpressionHost.Provider value={expressionContext}>
          <CanvasOperationInspectorPanels
            title={title}
            tab={tab}
            onTabChange={setTab}
            copy={copy}
            editing={editing}
            selectedOnly={selectedOnly}
            onSelectedOnlyChange={(next) => updateInspector({ selectedOnly: next })}
            hasExpression={hasExpression}
            setExpressionHost={setExpressionHost}
            restriction={restriction}
            showInspectionHint={readOnly && onEdit == null}
            sqlBlockedHint={editing && hasSql ? copy.finishEditingForSql : undefined}
            output={output}
            sqlOutput={sqlOutput}
          >
            {children}
          </CanvasOperationInspectorPanels>
        </CanvasOperationExpressionHost.Provider>
      </CanvasOutputPresentation.Provider>
    </section>
  );
}
