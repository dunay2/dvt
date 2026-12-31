/** Owned concern: render passive node properties from a table-like Inspector read model. */
import { useState, type ReactNode } from 'react';

import type { InspectorPanelContribution } from '../../plugins/contracts/PluginManifest';
import { PluginContributionBoundary } from '../../plugins/PluginContributionBoundary';
import { inspectorVisualClasses } from './inspectorVisualTokens';
import type { CanonicalNode } from '../../types/canonical';
import { Tabs, TabsContent } from '../ui/tabs';
import { NodePropertyTabsNavigation, resolveNodePropertySlots } from './NodePropertyTabsNavigation';
import { cn } from '../ui/utils';
import { NodePropertySectionView } from './NodePropertySectionView';
import type { NodePropertyTableCellRenderContext } from './NodePropertyTable';
import { SourceColumnsPanel } from './SourceColumnsPanel';
import { SourceInputsOutputsPanel } from './SourceInputsOutputsPanel';
import { isInspectorSource } from './nodePropertyTopologyRows';
import type { NodePropertiesReadModel, NodePropertySection } from './nodePropertiesContracts';
import type { GraphNodeColumn } from '../../plugins/graph/graphNodeColumnContracts';

export type NodePropertiesTabsProps = Readonly<{
  node: CanonicalNode;
  model: NodePropertiesReadModel;
  activeRunId: string | null;
  panels: readonly InspectorPanelContribution[];
  activeTab: string;
  primarySectionIds?: readonly NodePropertySection['id'][];
  persistentSectionIds?: readonly NodePropertySection['id'][];
  beforePanels?: ReactNode;
  sectionBeforeChildren?: Partial<Record<NodePropertySection['id'], ReactNode>>;
  sectionAfterChildren?: Partial<Record<NodePropertySection['id'], ReactNode>>;
  moreLabel: string;
  tagsEditor?: ReactNode;
  fillAvailableHeight?: boolean;
  slotPrefix?: string;
  surface?: 'inspector' | 'workbench';
  showSectionCountBadge?: boolean;
  sourceListOrdering?: Readonly<{
    canReorder: boolean;
    workspaceLayoutKey: string | null;
  }>;
  sourceTransferColumns?: readonly GraphNodeColumn[];
  renderTableCell?: (context: NodePropertyTableCellRenderContext) => ReactNode;
  onActiveTabChange: (tab: string) => void;
  onHide: () => void;
}>;

export function NodePropertiesTabs(props: NodePropertiesTabsProps): JSX.Element {
  const {
    model,
    node,
    panels,
    activeTab,
    primarySectionIds,
    slotPrefix,
    surface = 'inspector',
    fillAvailableHeight = false,
    moreLabel,
    onActiveTabChange,
  } = props;
  const [sourceColumnDetail, setSourceColumnDetail] = useState<{
    nodeId: string;
    name: string;
  } | null>(null);
  const hasSourceColumns = node.kind === 'dvt:source' && node.pluginId === 'dvt.warehouse-source';
  const detail = resolveSourceColumnDetail({
    detail: sourceColumnDetail,
    nodeId: node.id,
    activeTab,
    hasSourceColumns,
  });
  if (detail.reset) setSourceColumnDetail(null);
  const detailColumnName = detail.columnName;
  const slots = resolveNodePropertySlots(slotPrefix);

  return (
    <Tabs
      data-slot={slots.root}
      value={activeTab}
      onValueChange={onActiveTabChange}
      className={cn(
        surface === 'workbench' ? inspectorVisualClasses.contextPanelWorkbenchTabs : 'gap-4',
        fillAvailableHeight && 'h-full min-h-0'
      )}
    >
      <NodePropertyTabsNavigation
        slots={slots}
        detailColumnName={detailColumnName}
        surface={surface}
        model={model}
        panels={panels}
        activeTab={activeTab}
        primarySectionIds={primarySectionIds}
        moreLabel={moreLabel}
        onActiveTabChange={onActiveTabChange}
      />

      {model.sections.map((section) => (
        <NodePropertyContent
          key={section.id}
          {...props}
          section={section}
          slots={slots}
          detailColumnName={detailColumnName}
          hasSourceColumns={hasSourceColumns}
          onDetailColumnChange={(name) =>
            setSourceColumnDetail(name == null ? null : { nodeId: node.id, name })
          }
        />
      ))}

      {panels.map((panel) => {
        const PanelComponent = panel.component;
        return (
          <TabsContent key={panel.id} value={panel.id} className="m-0">
            <PluginContributionBoundary resetKey={`${node.id}:${panel.id}`} fallback={null}>
              <PanelComponent
                node={node}
                activeRunId={props.activeRunId}
                onClose={props.onHide}
                tagsEditor={props.tagsEditor}
              />
            </PluginContributionBoundary>
          </TabsContent>
        );
      })}
    </Tabs>
  );
}

function NodePropertyContent(
  props: NodePropertiesTabsProps &
    Readonly<{
      section: NodePropertySection;
      slots: ReturnType<typeof resolveNodePropertySlots>;
      detailColumnName: string | null;
      hasSourceColumns: boolean;
      onDetailColumnChange: (name: string | null) => void;
    }>
) {
  const {
    section,
    slots,
    activeTab,
    persistentSectionIds = [],
    sectionBeforeChildren,
    sectionAfterChildren,
    beforePanels,
    fillAvailableHeight = false,
    detailColumnName,
    hasSourceColumns,
    onDetailColumnChange,
  } = props;
  const beforeBody =
    sectionBeforeChildren?.[section.id] ?? (section.id === 'general' ? beforePanels : null);
  const afterBody = sectionAfterChildren?.[section.id];
  return (
    <TabsContent
      key={section.id}
      value={section.id}
      forceMount={persistentSectionIds.includes(section.id) ? true : undefined}
      data-slot={`${slots.sectionPrefix}-${section.id}-content`}
      className={cn(
        'm-0 data-[state=inactive]:hidden',
        fillAvailableHeight && section.id === activeTab && 'min-h-0 overflow-hidden'
      )}
    >
      <NodePropertySectionBody
        {...props}
        section={section}
        slots={slots}
        beforeBody={beforeBody}
        afterBody={afterBody}
        detailColumnName={detailColumnName}
        onDetailColumnChange={onDetailColumnChange}
        hasSourceColumns={hasSourceColumns}
      />
    </TabsContent>
  );
}

function NodePropertySectionBody({
  section,
  slots,
  node,
  surface = 'inspector',
  showSectionCountBadge = false,
  fillAvailableHeight = false,
  activeTab,
  renderTableCell,
  sourceListOrdering,
  sourceTransferColumns,
  beforeBody,
  afterBody,
  detailColumnName,
  hasSourceColumns,
  onDetailColumnChange,
}: NodePropertiesTabsProps &
  Readonly<{
    section: NodePropertySection;
    slots: ReturnType<typeof resolveNodePropertySlots>;
    beforeBody: ReactNode;
    afterBody: ReactNode;
    detailColumnName: string | null;
    hasSourceColumns: boolean;
    onDetailColumnChange: (name: string | null) => void;
  }>) {
  const sourceOrdering: Partial<NonNullable<NodePropertiesTabsProps['sourceListOrdering']>> =
    sourceListOrdering ?? {};
  const sourceColumns = hasSourceColumns && section.id === 'columns';
  const sourceOutputs = isInspectorSource(node) && section.id === 'inputs-outputs';
  return (
    <>
      {sourceColumns ? (
        <SourceColumnsPanel
          key={node.id}
          node={node}
          detailColumnName={detailColumnName}
          onDetailColumnChange={onDetailColumnChange}
          beforeBody={beforeBody}
          afterBody={afterBody}
          canReorder={sourceOrdering.canReorder}
          workspaceLayoutKey={sourceOrdering.workspaceLayoutKey}
          transferColumns={sourceTransferColumns}
        />
      ) : sourceOutputs ? (
        <SourceInputsOutputsPanel
          key={node.id}
          node={node}
          section={section}
          beforeBody={beforeBody}
          afterBody={afterBody}
          canReorder={sourceOrdering.canReorder}
          workspaceLayoutKey={sourceOrdering.workspaceLayoutKey}
        />
      ) : (
        <NodePropertySectionView
          section={section}
          slots={slots}
          surface={surface}
          showCountBadge={showSectionCountBadge}
          fillAvailableHeight={fillAvailableHeight && section.id === activeTab}
          beforeBody={beforeBody}
          afterBody={afterBody}
          renderTableCell={renderTableCell}
        />
      )}
    </>
  );
}

function resolveSourceColumnDetail({
  detail,
  nodeId,
  activeTab,
  hasSourceColumns,
}: Readonly<{
  detail: { nodeId: string; name: string } | null;
  nodeId: string;
  activeTab: string;
  hasSourceColumns: boolean;
}>) {
  const matches = detail?.nodeId === nodeId && activeTab === 'columns';
  return {
    reset: detail != null && !matches,
    columnName: hasSourceColumns && matches ? detail!.name : null,
  };
}
