/** Owned concern: render recorded graph-node columns as a compact disclosure. */
import { ChevronDown, ChevronUp, Table } from 'lucide-react';
import { useId, useState, type ReactElement } from 'react';

import { canvasNodeEmbeddedControlProps } from '../../components/canvas/canvasNodeInteractionBoundary';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import type { GraphNodeColumn, GraphNodeColumnSectionProps } from './graphNodeColumnContracts';
import { resolveGraphNodeCardCopy } from './graphNodeCardCopyTokens';
import { GraphNodeColumnRow } from './GraphNodeColumnRow';
import { GraphNodeCalculatedColumnForm } from './GraphNodeCalculatedColumnForm';
import { graphNodeColumnClasses } from './graphColumnVisualTokens';
import { useGraphNodeColumnSectionState } from './useGraphNodeColumnSectionState';
import { resolveNodeKindRegistration } from '../nodeTypeRegistry';

const compactRemainderClassName =
  'nodrag nopan mt-1 inline-flex cursor-pointer items-center rounded-sm px-1 py-1 text-left text-[11px] font-medium text-blue-300 transition-colors hover:text-blue-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-blue-400';

type SectionState = ReturnType<typeof useGraphNodeColumnSectionState>;
type SectionCopy = ReturnType<typeof resolveGraphNodeCardCopy>;

function columnId(column: GraphNodeColumn): string {
  return column.id ?? column.name;
}

function appendCandidates(column: GraphNodeColumn, columns: readonly GraphNodeColumn[]) {
  const { children } = column;
  if (children == null) return [];
  const childIds = new Set(children.map(columnId));
  const childReferences = new Set(children.map((child) => child.sourceReference));
  childReferences.delete(undefined);
  return columns.filter((candidate) => {
    if (candidate.children != null || candidate.output === false) return false;
    const id = columnId(candidate);
    if (id === columnId(column) || childIds.has(id)) return false;
    return !childReferences.has(candidate.sourceReference);
  });
}

function GraphNodeColumnRows({
  props,
  section,
  copy,
  onAlias,
  listId,
}: Readonly<{
  props: GraphNodeColumnSectionProps;
  section: SectionState;
  copy: SectionCopy;
  onAlias: (id: string) => void;
  listId: string;
}>) {
  const {
    resource,
    nodeId,
    portDirections = [],
    activeColumnHandleId,
    onColumnPortActivate,
    onStructuredFieldApply,
    onCalculatedColumnAdd,
    onColumnOutputToggle,
    onColumnReorder,
  } = props;
  const { orderedColumns } = section.columnReorder;
  const composition = section.compositionRequest ?? undefined;
  const compositionField = composition == null ? null : columnId(composition.targetColumn);
  return (
    <div id={listId} data-slot="graph-node-column-list" className={graphNodeColumnClasses.list}>
      {resource != null && props.columns.length === 0 && <span>{copy.noDeclaredFieldsLabel}</span>}
      {section.visibleColumns.map((column) => (
        <GraphNodeColumnRow
          onColumnInspect={props.onColumnInspect}
          key={section.columnReorder.rowKey(column)}
          column={column}
          nodeId={nodeId}
          portDirections={portDirections}
          activeColumnHandleId={activeColumnHandleId}
          copy={copy}
          view={props.view}
          showSourceName={props.showSourceName ?? column.sourceNodeName != null}
          reorder={section.columnReorder}
          unavailableAliases={orderedColumns
            .filter((candidate) => columnId(candidate) !== columnId(column))
            .map((candidate) => candidate.name)}
          structuredAppendCandidates={appendCandidates(column, orderedColumns)}
          compositionRequest={compositionField === columnId(column) ? composition : undefined}
          onCompositionDismiss={section.dismissComposition}
          focusRequested={section.pendingFocusFieldId === columnId(column)}
          onFocusFulfilled={section.fulfillCreatedColumnFocus}
          onFunctionApplied={section.revealCreatedColumn}
          onCreateAlias={
            onCalculatedColumnAdd == null || column.output === false
              ? undefined
              : () => onAlias(column.sourceReference ?? columnId(column))
          }
          onColumnPortActivate={onColumnPortActivate}
          onStructuredFieldApply={onStructuredFieldApply}
          onColumnOutputToggle={onColumnOutputToggle}
          onColumnReorder={onColumnReorder}
        />
      ))}
    </div>
  );
}

function GraphNodeColumnToggle({
  resource,
  count,
  label,
  listId,
  section,
}: Readonly<{
  resource: GraphNodeColumnSectionProps['resource'];
  count: number;
  label: string;
  listId: string;
  section: SectionState;
}>): ReactElement {
  const Icon =
    resource == null ? Table : (resolveNodeKindRegistration(resource.kind).icon ?? Table);
  const Chevron = section.columnsExpanded ? ChevronUp : ChevronDown;
  return (
    <button
      type="button"
      data-slot="graph-node-column-toggle"
      {...canvasNodeEmbeddedControlProps}
      aria-expanded={section.columnsExpanded}
      aria-controls={listId}
      onClick={(event) => {
        event.stopPropagation();
        section.toggleDisclosure();
      }}
      className={graphNodeColumnClasses.toggle}
    >
      <span className={graphNodeColumnClasses.toggleLabel}>
        <Icon className={graphNodeColumnClasses.toggleIcon} aria-hidden="true" />
        <span className="truncate" title={resource?.label}>
          {resource?.label ?? label}
        </span>{' '}
        <span>({count})</span>
      </span>
      <Chevron className={graphNodeColumnClasses.toggleIcon} aria-hidden="true" />
    </button>
  );
}

export function GraphNodeColumnSection(props: GraphNodeColumnSectionProps): ReactElement {
  const { columns, expressionInputs = columns, nodeId, onCalculatedColumnAdd, onAutomap } = props;
  const applicationLanguage = useApplicationLanguageStore((state) => state.language);
  const copy = resolveGraphNodeCardCopy(applicationLanguage);
  const columnListId = useId();
  const section = useGraphNodeColumnSectionState(props);
  const [aliasFieldId, setAliasFieldId] = useState<string | null>(null);
  const remainderActionLabel = copy.remainingColumnsLabelTemplate.replace(
    '{count}',
    String(section.remainingColumnCount)
  );
  const compactRemainderLabel = copy.compactRemainingColumnsLabelTemplate.replace(
    '{count}',
    String(section.remainingColumnCount)
  );
  const compactCollapseLabel = copy.compactCollapseColumnsLabel;
  return (
    <div data-slot="graph-node-column-section" className={graphNodeColumnClasses.shell}>
      <GraphNodeColumnToggle
        resource={props.resource}
        count={columns.length}
        label={copy.columnsLabel}
        listId={columnListId}
        section={section}
      />

      {section.columnsExpanded ? (
        <div className={graphNodeColumnClasses.disclosure}>
          <GraphNodeColumnRows
            props={props}
            section={section}
            copy={copy}
            onAlias={setAliasFieldId}
            listId={columnListId}
          />
          {nodeId != null && onCalculatedColumnAdd != null && expressionInputs.length > 0 ? (
            <GraphNodeCalculatedColumnForm
              key={aliasFieldId ?? 'new-column'}
              nodeId={nodeId}
              initialInputFieldId={aliasFieldId ?? undefined}
              onClose={() => setAliasFieldId(null)}
              inputColumns={expressionInputs}
              onSubmit={onCalculatedColumnAdd}
              onApplied={section.revealCreatedColumn}
            />
          ) : null}
          {section.remainingColumnCount > 0 ? (
            <button
              type="button"
              data-slot="graph-node-column-remainder-toggle"
              {...canvasNodeEmbeddedControlProps}
              aria-expanded={section.showAllColumns}
              aria-controls={columnListId}
              onClick={(event) => {
                event.stopPropagation();
                section.toggleAllColumns();
              }}
              className={compactRemainderClassName}
            >
              <span className="sr-only">
                {section.showAllColumns ? copy.showFirstFiveColumnsLabel : remainderActionLabel}
              </span>
              <span aria-hidden="true">
                {section.showAllColumns ? compactCollapseLabel : compactRemainderLabel}
              </span>
            </button>
          ) : null}
          {onAutomap != null ? (
            <button
              type="button"
              data-slot="graph-node-column-automap"
              {...canvasNodeEmbeddedControlProps}
              onClick={onAutomap}
              className={graphNodeColumnClasses.automap}
            >
              {copy.automapColumnsLabel}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
