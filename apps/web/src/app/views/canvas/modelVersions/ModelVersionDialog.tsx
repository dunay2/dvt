/** Choose a saved model or the project before comparing Git revisions. */
import { useState } from 'react';
import { skipToken, useQuery } from '@tanstack/react-query';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '../../../components/ui/dialog';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { queryKeys } from '../../../queries/queryKeys';
import { useWorkspaceQueryContext } from '../../../queries/workspaceQueries';
import { useApplicationLanguageStore } from '../../../stores/applicationLanguageStore';
import {
  resolveGraphDraftAuthoringCanvasId,
  type CanvasAuthoringDraftReadModel,
} from '../canvasDraftReadModel';
import { modelVersionCopy, type VersionCopy } from './modelVersionCopy';
import { projectPath, versionTargets } from './modelVersionTargets';
import { useModelVersions, type ModelVersionsState, type ReviewTarget } from './useModelVersions';
import { VersionComparison } from './VersionComparison';
import styles from './ModelVersions.module.css';

type Props = Omit<ReviewTarget, 'path' | 'record'> &
  Readonly<{ initialId?: string; canvasId: string }>;
export function ModelVersionDialog(props: Props) {
  const { layoutKey } = useWorkspaceQueryContext();
  const { data } = useQuery<CanvasAuthoringDraftReadModel>({
    queryKey: queryKeys.workspace.forLayout(layoutKey).graphDraft(),
    queryFn: skipToken,
    enabled: false,
  });
  const copy = modelVersionCopy(useApplicationLanguageStore((state) => state.language));
  const record = resolveGraphDraftAuthoringCanvasId(data) ? data?.record : null;
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) props.close();
      }}
    >
      <DialogContent className="sm:max-w-4xl max-h-[88vh] overflow-auto">
        <DialogTitle>{copy.title}</DialogTitle>
        {record ? (
          <ChooseVersion key={layoutKey} {...props} record={record} copy={copy} />
        ) : (
          <DialogDescription>{copy.pending}</DialogDescription>
        )}
      </DialogContent>
    </Dialog>
  );
}

type Copy = Readonly<{ copy: VersionCopy }>;
function ChooseVersion({
  initialId,
  canvasId,
  copy,
  ...target
}: Props & Pick<ReviewTarget, 'record'> & Copy) {
  const models = versionTargets(target.record.draft);
  const first = models.find((item) => item.id === initialId && item.canvasId === canvasId);
  const [path, setPath] = useState(initialId ? (first?.path ?? '') : projectPath);
  const found = path === projectPath || models.some((item) => item.path === path);
  return (
    <>
      <select
        className={styles.select}
        aria-label={copy.target}
        value={found ? path : ''}
        onChange={(event) => setPath(event.target.value)}
      >
        {!found && (
          <option disabled value="">
            {copy.missing}
          </option>
        )}
        <option value={projectPath}>{copy.project}</option>
        {models.map((item) => (
          <option key={item.path} value={item.path}>
            {item.label}
          </option>
        ))}
      </select>
      <DialogDescription>
        {path === projectPath ? copy.projectInfo : copy.modelInfo}
      </DialogDescription>
      {found && <GitVersions key={path} path={path} {...target} copy={copy} />}
    </>
  );
}

function GitVersions({ copy, ...target }: ReviewTarget & Copy) {
  const version = useModelVersions(target);
  const { prepared, status } = version;
  return (
    <>
      {!target.durable && <p role="status">{copy.pending}</p>}
      {target.writable && !prepared && (
        <form
          className={styles.line}
          onSubmit={(event) => {
            event.preventDefault();
            if (target.durable) void version.commit();
          }}
        >
          <Input
            maxLength={200}
            aria-label={copy.message}
            placeholder={copy.message}
            value={version.message}
            disabled={status.busy}
            onChange={(event) => version.setMessage(event.target.value)}
          />
          <Button type="submit" disabled={!target.durable || status.busy}>
            {copy.commit}
          </Button>
        </form>
      )}
      {status.message && <p role="status">{copy[status.message]}</p>}
      <div className={prepared ? undefined : styles.columns}>
        {!prepared && <History version={version} copy={copy} />}
        <VersionComparison target={target} version={version} copy={copy} />
      </div>
    </>
  );
}

function History({ version, copy }: Copy & Readonly<{ version: ModelVersionsState }>) {
  const { pages, revision, setSelected } = version;
  const entries = pages.data?.pages.flat() ?? [];
  return (
    <div className={styles.history}>
      <strong>{copy.history}</strong>
      {pages.isPending && <p>{copy.loading}</p>}
      {pages.isSuccess && !entries.length && <p>{copy.empty}</p>}
      {pages.isError && <p role="alert">{copy.unavailable}</p>}
      {entries.map((item) => (
        <button
          type="button"
          key={item.commitSha}
          aria-pressed={revision === item.commitSha}
          onClick={() => setSelected(item.commitSha)}
        >
          <strong>{item.subject}</strong>
          <small>
            {item.shortSha} · {item.authorName} · {new Date(item.authoredAt).toLocaleString()}
          </small>
        </button>
      ))}
      {pages.hasNextPage && (
        <Button
          variant="ghost"
          disabled={pages.isFetching}
          onClick={() => void pages.fetchNextPage()}
        >
          {copy.more}
        </Button>
      )}
    </div>
  );
}
