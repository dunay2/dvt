/** Fetch only the requested explorer. Entries use the same read models as Runs and Code. */
import type { RunSummaryItem } from '../../../ports/runs';
import type { WorkspaceScope } from '../../../ports/sessionContext';
import { useState } from 'react';
import { FileCode2, GitCommitHorizontal, History } from 'lucide-react';
import { useScopedRunSummariesQuery } from '../../../queries/runsQueries';
import {
  useWorkspaceFileHistoryQuery,
  useWorkspaceFileTreeQuery,
  useWorkspaceQueryContext,
} from '../../../queries/workspaceQueries';
import { flattenCodeWorkspaceFiles } from '../../code/codeViewFileSelection';
import {
  buildRunOperationalRows,
  filterRunOperationalRows,
  sortRunOperationalRows,
  DEFAULT_RUN_OPERATIONAL_TABLE_STATE,
} from '../../runs/runOperationalTableModel';
import { useRunStatesCopy } from '../../runs/runStatesCopy';
import type { CanvasExplorerCopy } from './CanvasExplorer.types';
import { CanvasExplorerSearch } from './CanvasExplorerCatalog.templates';
import { normalizeCanvasExplorerQuery } from './canvasExplorerSearch';
import catalogue from './CanvasExplorer.module.css';
import styles from './WorkbenchExplorer.module.css';

type Props = Readonly<{ copy: CanvasExplorerCopy }>;

function FailedRead({
  message,
  copy,
  retry,
}: Props & Readonly<{ message: string; retry: () => void }>) {
  return (
    <div className={catalogue.empty}>
      <p role="alert">{message}</p>
      <button className={catalogue.retry} type="button" onClick={retry}>
        {copy.retry}
      </button>
    </div>
  );
}

function FileRevisions({ path, copy }: Props & Readonly<{ path: string }>) {
  const versions = useWorkspaceFileHistoryQuery(path);
  if (versions.isError)
    return (
      <FailedRead
        message={copy.versionsUnavailable}
        copy={copy}
        retry={() => void versions.refetch()}
      />
    );
  if (versions.isPending) return <p role="status">{copy.loadingFiles}</p>;
  if (!versions.data?.length) return <p>{copy.noVersions}</p>;
  return (
    <>
      {versions.data.map((revision) => (
        <p className={styles.revision} key={revision.commitSha}>
          <strong>{revision.subject}</strong>
          <GitCommitHorizontal aria-hidden="true" size={14} /> {revision.shortSha} ·{' '}
          {revision.authorName}
        </p>
      ))}
    </>
  );
}

function ExplorerFile({ path, copy }: Props & Readonly<{ path: string }>) {
  const [open, setOpen] = useState(false);
  return (
    <details className={styles.entry} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>
        <FileCode2 aria-hidden="true" />
        <span className={styles.name} title={path}>
          {path}
        </span>
      </summary>
      {open && <FileRevisions path={path} copy={copy} />}
    </details>
  );
}

type SearchProps = Props & Readonly<{ search: readonly [string, (value: string) => void] }>;
function ProjectFiles({ copy, search }: SearchProps) {
  const files = useWorkspaceFileTreeQuery();
  const [filter, setFilter] = search;
  if (files.isError)
    return (
      <FailedRead message={copy.filesUnavailable} copy={copy} retry={() => void files.refetch()} />
    );
  if (files.isPending)
    return (
      <p role="status" className={catalogue.empty}>
        {copy.loadingFiles}
      </p>
    );
  const query = normalizeCanvasExplorerQuery(filter);
  const items = flattenCodeWorkspaceFiles(files.data).filter(({ path }) =>
    path.toLocaleLowerCase().includes(query)
  );
  return (
    <>
      <CanvasExplorerSearch label={copy.filterFiles} value={filter} onChange={setFilter} />
      {items.map(({ path }) => (
        <ExplorerFile key={path} path={path} copy={copy} />
      ))}
      {items.length === 0 && (
        <p className={catalogue.empty}>{query ? copy.noMatches : copy.noFiles}</p>
      )}
    </>
  );
}

export function ExplorerFiles({ copy, search }: SearchProps) {
  return (
    <div className={catalogue.listPanel}>
      <h4 className={catalogue.heading}>{copy.filesPanel}</h4>
      <ProjectFiles copy={copy} search={search} />
    </div>
  );
}

function matchesWorkspace(run: RunSummaryItem, scope: WorkspaceScope): boolean {
  return (
    (run.tenantId ?? scope.tenantId) === scope.tenantId &&
    (run.projectId ?? scope.projectId) === scope.projectId &&
    (run.environment ?? scope.environmentId) === scope.environmentId
  );
}

function RunList({ copy, search }: SearchProps) {
  const { scope, layoutKey } = useWorkspaceQueryContext();
  const runs = useScopedRunSummariesQuery(layoutKey);
  const { copy: labels, language } = useRunStatesCopy();
  const [query, setQuery] = search;
  if (runs.isError)
    return (
      <FailedRead
        message={labels.runsUnavailableTitle}
        copy={copy}
        retry={() => void runs.refetch()}
      />
    );
  if (runs.isPending)
    return (
      <p role="status" className={catalogue.empty}>
        {labels.loadingRuns}
      </p>
    );
  const scoped = runs.data.filter((run) => matchesWorkspace(run, scope));
  const { sort, filters } = DEFAULT_RUN_OPERATIONAL_TABLE_STATE;
  const rows = filterRunOperationalRows(buildRunOperationalRows(scoped, language), {
    ...filters,
    query,
  });
  return (
    <>
      <CanvasExplorerSearch label={labels.runTableSearchLabel} value={query} onChange={setQuery} />
      {sortRunOperationalRows(rows, sort).map((run) => (
        <details className={styles.entry} key={run.runId}>
          <summary>
            <History aria-hidden="true" />
            <span className={styles.name} title={run.runId}>
              {run.runId}
            </span>
            <span data-status={run.status}>{labels.statusLabels[run.status]}</span>
          </summary>
          <dl>
            <dt>{labels.runTableHeaders.started}</dt>
            <dd>{run.startedAtLabel}</dd>
            <dt>{labels.runTableHeaders.duration}</dt>
            <dd>{run.durationLabel}</dd>
            <dt>{labels.runTableHeaders.environment}</dt>
            <dd>{scope.environmentId}</dd>
          </dl>
        </details>
      ))}
      {rows.length === 0 && (
        <p className={catalogue.empty}>{query ? labels.runTableEmptyFiltered : labels.emptyRuns}</p>
      )}
    </>
  );
}

export function ExplorerRuns({ copy, search }: SearchProps) {
  return (
    <div className={catalogue.listPanel}>
      <h4 className={catalogue.heading}>{copy.runsPanel}</h4>
      <RunList copy={copy} search={search} />
    </div>
  );
}
