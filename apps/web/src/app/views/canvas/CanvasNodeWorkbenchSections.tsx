/** Compose existing inspector sections and editors; no semantic decisions or draft mutations. */
import type { ReactNode } from 'react';

import { PluginContributionBoundary } from '../../plugins/PluginContributionBoundary';
import { NodePropertiesTabs } from '../../components/inspector/NodePropertiesTabs';
import type { NodePropertySectionId } from '../../components/inspector/nodePropertiesContracts';
import { CanvasInstanceSourceField } from './CanvasInstanceSourceField';
import { hasCanvasInspectorNodeDraftChanges } from './canvasInspectorAuthoringModel';
import { CanvasInspectorAuthoringSection } from './CanvasInspectorAuthoringSection';
import type { CanvasNodeWorkbenchContribution } from './canvasNodeWorkbenchContribution';
import { DvtTransformCodeWorkbenchContent } from './DvtTransformCodeWorkbenchContent';
import { SourceOverviewPanel } from './SourceOverviewPanel';
import { CanvasModelIdentityField } from './CanvasModelIdentityField';
import type {
  CanvasNodeWorkbenchController,
  CanvasNodeWorkbenchPanelProps,
} from './useCanvasNodeWorkbenchController';

function renderWorkbenchContributions(
  contributions: readonly CanvasNodeWorkbenchContribution[] | undefined,
  nodeId: string
): ReactNode {
  if (contributions == null || contributions.length === 0) {
    return null;
  }

  return contributions.map((contribution) => (
    <PluginContributionBoundary
      key={contribution.id}
      resetKey={`${nodeId}:${contribution.id}`}
      fallback={null}
    >
      {contribution.content}
    </PluginContributionBoundary>
  ));
}

function buildContributionChildrenBySection(
  contributionsBySection: ReadonlyMap<
    NodePropertySectionId,
    readonly CanvasNodeWorkbenchContribution[]
  >,
  nodeId: string
): Partial<Record<NodePropertySectionId, ReactNode>> {
  return Object.fromEntries(
    Array.from(contributionsBySection, ([sectionId, contributions]) => [
      sectionId,
      renderWorkbenchContributions(contributions, nodeId),
    ])
  );
}

type SectionContent = Partial<Record<NodePropertySectionId, ReactNode>>;
function addAuthoringFields({
  renderAuthoringSection,
  sectionBeforeChildren,
  sectionAfterChildren,
  approvedWarehouseSourceOverview,
  semanticDvtTransform,
}: Readonly<{
  renderAuthoringSection: (section: 'general' | 'code' | 'sink') => JSX.Element;
  sectionBeforeChildren: SectionContent;
  sectionAfterChildren: SectionContent;
  approvedWarehouseSourceOverview: boolean;
  semanticDvtTransform: boolean;
}>): void {
  if (!approvedWarehouseSourceOverview) {
    sectionBeforeChildren.general = (
      <>
        {renderAuthoringSection('general')}
        {sectionBeforeChildren.general}
      </>
    );
  }
  for (const sectionId of ['code', 'sink'] as const) {
    if (sectionId === 'code' && semanticDvtTransform) continue;
    sectionAfterChildren[sectionId] = (
      <>
        {sectionAfterChildren[sectionId]}
        {renderAuthoringSection(sectionId)}
      </>
    );
  }
}

type WorkbenchProps = CanvasNodeWorkbenchPanelProps & { controller: CanvasNodeWorkbenchController };
function buildWorkbenchSections({
  nodes,
  edges,
  authoring,
  controller,
  codeProjection,
}: Pick<WorkbenchProps, 'nodes' | 'edges' | 'authoring' | 'controller' | 'codeProjection'>) {
  const {
    node,
    copy,
    draftController,
    presentationTruth,
    semanticDvtTransform,
    approvedWarehouseSourceOverview,
    baseModel,
    contributionModel,
  } = controller;
  const renderAuthoringSection = (
    section: 'general' | 'columns' | 'code' | 'sink'
  ): JSX.Element => (
    <div data-slot="canvas-node-workbench-authoring" className="space-y-3 pt-1">
      <CanvasInspectorAuthoringSection
        node={node}
        nodes={nodes}
        edges={edges}
        authoring={authoring}
        section={section}
        draftController={draftController}
      />
    </div>
  );
  const sectionBeforeChildren = buildContributionChildrenBySection(
    contributionModel.beforeBodyBySection,
    node.id
  );
  const sectionAfterChildren = buildContributionChildrenBySection(
    contributionModel.afterBodyBySection,
    node.id
  );
  if (semanticDvtTransform) {
    sectionAfterChildren.code = (
      <>
        {sectionAfterChildren.code}
        <DvtTransformCodeWorkbenchContent
          key={`${node.id}:${presentationTruth.code.kind === 'canonical' ? presentationTruth.code.digest : presentationTruth.code.kind}`}
          transformNode={node}
          nodes={nodes}
          edges={edges}
          codeProjection={codeProjection}
          {...(presentationTruth.code.kind === 'canonical'
            ? { canonicalContent: presentationTruth.code.content }
            : {})}
          copy={copy}
        />
      </>
    );
  }
  if (approvedWarehouseSourceOverview) {
    sectionBeforeChildren.general = (
      <>
        <SourceOverviewPanel
          node={node}
          nodes={nodes}
          edges={edges}
          readModel={baseModel}
          authoring={authoring}
          draftController={draftController}
        />
        {sectionBeforeChildren.general}
      </>
    );
  }

  if (authoring.canEditNode)
    addAuthoringFields({
      renderAuthoringSection,
      sectionBeforeChildren,
      sectionAfterChildren,
      approvedWarehouseSourceOverview,
      semanticDvtTransform,
    });

  sectionBeforeChildren.general = (
    <>
      <CanvasInstanceSourceField
        node={node}
        nodes={nodes}
        edges={edges}
        authoring={authoring}
        dirty={hasCanvasInspectorNodeDraftChanges(node, draftController.draft)}
      />
      <CanvasModelIdentityField
        node={node}
        nodes={nodes}
        edges={edges}
        authoring={authoring}
        draftController={draftController}
      />
      {sectionBeforeChildren.general}
    </>
  );

  return { sectionBeforeChildren, sectionAfterChildren };
}

export function CanvasNodeWorkbenchSections({
  controller,
  authoring,
  activeRunId,
  onClose,
  ...content
}: CanvasNodeWorkbenchPanelProps & { controller: CanvasNodeWorkbenchController }): JSX.Element {
  const {
    node,
    copy,
    workspaceLayoutKey,
    renderTableCell,
    transferColumns,
    contributedSectionIds,
    panels,
    model,
    resolvedPrimarySectionIds,
    resolvedActiveTab,
    containsCanonicalCodeOutput,
    onActiveTabChange,
  } = controller;
  const { sectionBeforeChildren, sectionAfterChildren } = buildWorkbenchSections({
    ...content,
    controller,
    authoring,
  });
  return (
    <NodePropertiesTabs
      node={node}
      model={model}
      activeRunId={activeRunId}
      panels={panels}
      activeTab={resolvedActiveTab}
      primarySectionIds={resolvedPrimarySectionIds}
      persistentSectionIds={contributedSectionIds.has('code') ? ['code'] : undefined}
      sectionBeforeChildren={sectionBeforeChildren}
      sectionAfterChildren={sectionAfterChildren}
      fillAvailableHeight={containsCanonicalCodeOutput}
      moreLabel={copy.nodeWorkbenchMoreLabel}
      slotPrefix="canvas-node-workbench"
      surface="workbench"
      showSectionCountBadge
      sourceListOrdering={{ canReorder: authoring.canEditNode, workspaceLayoutKey }}
      sourceTransferColumns={transferColumns}
      renderTableCell={renderTableCell}
      onActiveTabChange={onActiveTabChange}
      onHide={onClose}
    />
  );
}
