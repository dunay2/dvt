/**
 * Owned concern: present Input and Output through one template with independent list identity.
 * @baseline GH-3578: local Input order must not override published Output order.
 * @baseline ADR-0064 / GH-3628: view selection cannot grant owner-denied column interaction.
 * @decision Scope section state by view and intersect its direction with caller-owned ports.
 * @consequence Switching tabs preserves independent identities and explicit port denial.
 * @version 1.1.0
 */
import { useState } from 'react';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '../../components/ui/tabs';
import { canvasNodeEmbeddedControlProps } from '../../components/canvas/canvasNodeInteractionBoundary';
import type {
  GraphNodeColumnPortDirection,
  GraphNodeColumnSectionProps,
  GraphNodeColumn,
} from './graphNodeColumnContracts';
import { GraphNodeColumnSection } from './GraphNodeColumnSection';
import { graphNodeColumnClasses } from './graphColumnVisualTokens';
import { graphColumnTransferTarget } from './graphColumnTransfer';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { resolveGraphNodeCardCopy } from './graphNodeCardCopyTokens';
import styles from './GraphNodeColumnViews.module.css';

type ColumnView = 'input' | 'output';
type ColumnViewContentProps = GraphNodeColumnSectionProps &
  Readonly<{
    inputColumns: readonly GraphNodeColumn[];
    view: ColumnView;
    output: readonly GraphNodeColumn[];
    status: string | null;
  }>;

function outputStateLabel(
  state: GraphNodeColumnSectionProps['outputState'],
  copy: ReturnType<typeof resolveGraphNodeCardCopy>
): string | null {
  return state != null && state !== 'ready' ? copy.outputStateLabels[state] : null;
}

export function GraphNodeColumnViews(props: GraphNodeColumnSectionProps) {
  const [localView, setView] = useState<'input' | 'output'>('input');
  const language = useApplicationLanguageStore((state) => state.language);
  const copy = resolveGraphNodeCardCopy(language);
  const view = props.view ?? localView;
  if (props.inputColumns == null) return <GraphNodeColumnSection {...props} />;
  const output = props.columns.filter((column) => column.output !== false);
  const status = outputStateLabel(props.outputState, copy);
  return (
    <Tabs
      value={view}
      onValueChange={(next) => {
        if (next !== 'input' && next !== 'output') return;
        setView(next);
        props.onViewChange?.(next);
      }}
      className={graphNodeColumnClasses.views}
      {...(view === 'input'
        ? graphColumnTransferTarget(props)
        : {
            onDragOver: (event) => event.stopPropagation(),
            onDrop: (event) => event.stopPropagation(),
          })}
    >
      <div className={styles.switcher}>
        <div className={styles.heading} aria-hidden="true">
          {copy.columnsLabel}
        </div>
        <TabsList
          aria-label={copy.columnsLabel}
          className={graphNodeColumnClasses.viewList}
          {...canvasNodeEmbeddedControlProps}
        >
          <TabsTrigger
            value="input"
            aria-label={`${copy.inputColumnsLabel} (${props.inputColumns.length})`}
            className={graphNodeColumnClasses.viewTrigger}
          >
            {copy.inputLabel} ({props.inputColumns.length})
          </TabsTrigger>
          <TabsTrigger
            value="output"
            aria-label={`${copy.outputColumnsLabel} (${status ?? output.length})`}
            className={graphNodeColumnClasses.viewTrigger}
          >
            {copy.outputLabel} ({status ?? output.length})
          </TabsTrigger>
        </TabsList>
      </div>
      <TabsContent value={view} className={styles.panel}>
        <GraphNodeColumnViewContent
          {...props}
          inputColumns={props.inputColumns}
          view={view}
          output={output}
          status={status}
        />
      </TabsContent>
    </Tabs>
  );
}

function GraphNodeColumnViewContent({
  view,
  status,
  output,
  ...props
}: ColumnViewContentProps): JSX.Element {
  const columns = view === 'input' ? props.inputColumns : output;
  const viewDirection: GraphNodeColumnPortDirection = view === 'input' ? 'target' : 'source';
  const portDirections =
    props.portDirections == null || props.portDirections.includes(viewDirection)
      ? [viewDirection]
      : [];
  return view === 'output' && status != null ? (
    <div
      role="status"
      data-slot="graph-node-output-status"
      data-state={props.outputState}
      aria-busy={props.outputState === 'pending'}
      className={graphNodeColumnClasses.outputStatus}
    >
      {status}
    </div>
  ) : (
    <GraphNodeColumnSection
      key={view}
      {...props}
      columns={columns}
      inputColumns={undefined}
      view={view === 'input' ? 'input' : 'output'}
      showSourceName={view === 'input'}
      portDirections={portDirections}
      onColumnOutputToggle={undefined}
      onColumnReorder={undefined}
      onCalculatedColumnAdd={undefined}
      onStructuredFieldApply={undefined}
      onAutomap={undefined}
    />
  );
}
