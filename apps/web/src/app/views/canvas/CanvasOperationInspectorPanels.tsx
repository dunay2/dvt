/** Renders the inspector tab strip and panels without owning selection or commands. */
import type { RefCallback, ReactNode } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../components/ui/tabs';
import { Checkbox } from '../../components/ui/checkbox';
import type { CanvasSemanticEditorCopy } from './canvasSemanticEditorCopy';

const panelClass = 'min-h-0 overflow-auto p-3 data-[state=inactive]:hidden';

type Props = Readonly<{
  title: string;
  tab: string;
  onTabChange: (tab: string) => void;
  copy: CanvasSemanticEditorCopy;
  editing: boolean;
  selectedOnly: boolean;
  onSelectedOnlyChange: (selected: boolean) => void;
  hasExpression: boolean;
  setExpressionHost: RefCallback<HTMLDivElement>;
  showInspectionHint: boolean;
  restriction?: keyof CanvasSemanticEditorCopy['operatorRestrictions'];
  sqlBlockedHint?: string;
  children: ReactNode;
  output?: ReactNode;
  sqlOutput?: ReactNode;
}>;

function tabChoices(props: Props) {
  return [
    { value: 'tree', label: props.copy.expressionTree, visible: props.hasExpression },
    { value: 'properties', label: props.copy.properties, visible: true },
    { value: 'output', label: props.copy.output, visible: props.output != null },
    {
      value: 'sql',
      label: props.copy.sql,
      visible: props.sqlOutput != null || props.sqlBlockedHint != null,
    },
  ].filter((tab) => tab.visible);
}

function OutputPanel({
  output,
  editing,
  copy,
  selectedOnly,
  onSelectedOnlyChange,
}: Pick<Props, 'output' | 'editing' | 'copy' | 'selectedOnly' | 'onSelectedOnlyChange'>) {
  if (output == null) return null;
  return (
    <TabsContent value="output" data-value="output" forceMount className={panelClass}>
      {editing ? (
        <label className="mb-2 flex items-center gap-2 text-xs text-(--text-muted)">
          <Checkbox
            aria-label={copy.selectedFieldsOnly}
            checked={selectedOnly}
            onCheckedChange={(checked) => onSelectedOnlyChange(checked === true)}
          />
          {copy.selectedFieldsOnly}
        </label>
      ) : null}
      {output}
    </TabsContent>
  );
}

export function CanvasOperationInspectorPanels(props: Props): JSX.Element {
  return (
    <Tabs value={props.tab} onValueChange={props.onTabChange} className="min-h-0 flex-1 gap-0">
      <TabsList
        aria-label={props.title}
        className="workspace-navigation-tabs border-b border-(--border-subtle)"
      >
        {tabChoices(props).map(({ value, label }) => (
          <TabsTrigger
            key={value}
            value={value}
            data-slot={`canvas-operation-${value}-tab`}
            className="workspace-navigation-tab"
          >
            {label}
          </TabsTrigger>
        ))}
      </TabsList>
      <TabsContent value="tree" data-value="tree" forceMount className={panelClass}>
        <div ref={props.setExpressionHost} className="h-full min-h-64" />
      </TabsContent>
      <TabsContent
        value="properties"
        data-value="properties"
        forceMount
        className={`canvas-operation-panels ${panelClass}`}
      >
        <div className="canvas-operation-controls min-h-0 min-w-0">{props.children}</div>
        {props.showInspectionHint ? (
          <p data-slot="canvas-operation-restriction" className="text-xs text-(--text-muted)">
            {props.restriction
              ? props.copy.operatorRestrictions[props.restriction]
              : props.copy.inspectionOnly}
          </p>
        ) : null}
      </TabsContent>
      <OutputPanel {...props} />
      {props.sqlOutput == null && props.sqlBlockedHint == null ? null : (
        <TabsContent value="sql" className="min-h-0 overflow-auto p-3">
          {props.sqlBlockedHint == null ? (
            props.sqlOutput
          ) : (
            <output data-slot="canvas-operation-sql-editing">{props.sqlBlockedHint}</output>
          )}
        </TabsContent>
      )}
    </Tabs>
  );
}
