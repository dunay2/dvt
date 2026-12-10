/** Owned concern: render one card-owned operational data sample. */
import type { ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';

import { OperationalDrawerDataTable } from './OperationalDrawerDataTable';
import { OperationalDrawerLivePreviewFacts } from './OperationalDrawerLivePreviewFacts';
import styles from './OperationalDrawerDataTable.module.css';
import {
  OperationalDrawerEmptyState,
  OperationalDrawerPanelSurface,
} from './OperationalDrawerPanelPrimitives';
import type {
  OperationalDrawerContribution,
  OperationalDrawerDataSample,
} from './operationalDrawerContributionStore';

function formatDataSampleTemplate(
  template: string,
  values: Readonly<Record<'nodeName' | 'limit', string>>
): string {
  return template.replaceAll('{nodeName}', values.nodeName).replaceAll('{limit}', values.limit);
}

function OperationalDrawerSampleContent({
  copy,
  state,
  refresh,
}: Readonly<{
  copy: OperationalDrawerContribution['copy'];
  state: OperationalDrawerDataSample;
  refresh: ReactNode;
}>): JSX.Element {
  if (state.status === 'idle') {
    return <OperationalDrawerEmptyState>{copy.dataIdleMessage}</OperationalDrawerEmptyState>;
  }
  if (state.status === 'loading') {
    return (
      <p role="status">
        {formatDataSampleTemplate(copy.dataLoadingTemplate, {
          nodeName: state.nodeName,
          limit: '',
        })}
      </p>
    );
  }
  if (state.status === 'error') {
    const messages = {
      connection_not_found: copy.dataConnectionNotFoundTemplate,
      source_object_not_found: copy.dataSourceObjectNotFoundTemplate,
      unavailable: copy.dataUnavailableTemplate,
      unknown: copy.dataUnknownErrorTemplate,
    };
    return (
      <p role="alert">
        {formatDataSampleTemplate(messages[state.reason], { nodeName: state.nodeName, limit: '' })}
      </p>
    );
  }
  const { nodeName, sample } = state;
  const sampleKey =
    'objectId' in sample
      ? sample.objectId
      : 'transformNodeId' in sample
        ? sample.transformNodeId
        : nodeName;
  const values = { nodeName, limit: String(sample.limit) };
  return (
    <>
      <OperationalDrawerDataTable
        key={sampleKey}
        caption={formatDataSampleTemplate(copy.dataCaptionTemplate, values)}
        columns={sample.columns}
        rows={sample.rows}
        truncated={sample.truncated}
        nullValueLabel={copy.dataNullValue}
        toolbarActions={refresh}
        headingFacts={
          <OperationalDrawerLivePreviewFacts
            provenance={sample.provenance}
            copy={copy}
            placement="heading"
          />
        }
      />
      {sample.rows.length === 0 ? (
        <OperationalDrawerEmptyState>
          {formatDataSampleTemplate(copy.dataEmptyTemplate, values)}
        </OperationalDrawerEmptyState>
      ) : null}
    </>
  );
}

export function OperationalDrawerDataSamplePanel({
  contribution: { copy },
  dataSample: state,
  onRefresh,
}: Readonly<{
  contribution: OperationalDrawerContribution;
  dataSample: OperationalDrawerDataSample;
  onRefresh?: () => void;
}>): JSX.Element {
  const busy =
    state.status === 'loading' || (state.status === 'ready' && state.refreshing === true);
  const refresh =
    onRefresh == null ? null : (
      <button
        type="button"
        data-slot="data-sample-refresh"
        aria-label={copy.dataRefreshAction}
        title={copy.dataRefreshAction}
        aria-disabled={busy}
        aria-busy={busy}
        onClick={busy ? undefined : onRefresh}
      >
        <RefreshCw aria-hidden="true" />
        {state.status === 'ready' && busy ? (
          <span role="status" className={styles.srOnly}>
            {formatDataSampleTemplate(copy.dataLoadingTemplate, {
              nodeName: state.nodeName,
              limit: '',
            })}
          </span>
        ) : null}
      </button>
    );
  return (
    <OperationalDrawerPanelSurface
      dataSlot="bottom-operational-drawer-data"
      ariaLabel={copy.dataAriaLabel}
      textSm
      className={styles.samplePanel}
    >
      {state.status === 'ready' ? null : <div className={styles.actions}>{refresh}</div>}
      <OperationalDrawerSampleContent copy={copy} state={state} refresh={refresh} />
    </OperationalDrawerPanelSurface>
  );
}
