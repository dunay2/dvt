/** Owned concern: render route-contributed operational drawer panels. */
import type { ReactNode } from 'react';

import { OperationalDrawerDataSamplePanel } from './OperationalDrawerDataSamplePanel';
import {
  OperationalDrawerEmptyState,
  OperationalDrawerPanelSurface,
  OperationalDrawerProblemItem,
  OperationalDrawerProblemList,
  OperationalDrawerTabPanel,
} from './OperationalDrawerPanelPrimitives';
import type {
  OperationalDrawerContribution,
  OperationalDrawerTab,
  OperationalDrawerTabId,
} from './operationalDrawerContributionStore';
import { OperationalDrawerSelectionRecoveryView } from './OperationalDrawerSelectionRecoveryView';

export function BottomOperationalProblemsPanel({
  contribution,
  onReturnToWorkspace,
}: Readonly<{
  contribution: OperationalDrawerContribution;
  onReturnToWorkspace?: () => void;
}>): JSX.Element {
  const problems = contribution.problems.items;

  return (
    <OperationalDrawerPanelSurface
      dataSlot="bottom-operational-drawer-problems"
      ariaLabel={contribution.copy.problemsAriaLabel}
    >
      {problems.length === 0 ? (
        <OperationalDrawerEmptyState>
          {contribution.copy.noProblemsMessage}
        </OperationalDrawerEmptyState>
      ) : (
        <OperationalDrawerProblemList>
          {problems.map((problem) => (
            <OperationalDrawerProblemItem
              key={problem.id}
              detail={problem.detail}
              message={problem.message}
              severityLabel={contribution.copy.severity[problem.severity]}
              action={
                problem.action?.returnToWorkspace !== true
                  ? problem.action
                  : {
                      ...problem.action,
                      onAction: () => {
                        onReturnToWorkspace?.();
                        problem.action?.onAction();
                      },
                    }
              }
            />
          ))}
        </OperationalDrawerProblemList>
      )}
      {contribution.preview.selectionRecovery != null && (
        <OperationalDrawerSelectionRecoveryView {...contribution.preview.selectionRecovery} />
      )}
    </OperationalDrawerPanelSurface>
  );
}

export function BottomOperationalDrawerBody({
  activeTab,
  contribution,
}: Readonly<{
  activeTab: OperationalDrawerTabId | null;
  contribution: OperationalDrawerContribution | null;
}>): JSX.Element | null {
  if (contribution == null) return null;
  const renderTabBody = (tab: OperationalDrawerTab): ReactNode => {
    if (tab.content !== undefined) return tab.content;
    if (tab.dataSample !== undefined) {
      return (
        <OperationalDrawerDataSamplePanel
          contribution={contribution}
          dataSample={tab.dataSample}
          onRefresh={tab.onRefresh}
        />
      );
    }
    return null;
  };

  return (
    <>
      {contribution.tabs.map((tab) => (
        <OperationalDrawerTabPanel
          key={tab.id}
          active={activeTab === tab.id}
          tabId={tab.id}
          retainOnHide={tab.retainOnHide}
        >
          {renderTabBody(tab)}
        </OperationalDrawerTabPanel>
      ))}
    </>
  );
}
