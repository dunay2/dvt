/** Project views belong to the Flow explorer, directly below Models. */
import { useContext, useState } from 'react';
import { History, PanelsTopLeft, Save, Trash2 } from 'lucide-react';
import { useAuthorizationStore } from '../../../stores/authorizationStore';
import { useApplicationLanguageStore } from '../../../stores/applicationLanguageStore';
import { useWorkspaceQueryContext } from '../../../queries/workspaceQueries';
import { flattenCodeWorkspaceFiles } from '../../code/codeViewFileSelection';
import { normalizeCatalogueQuery } from '../explorer/canvasExplorerSearch';
import { CanvasExplorerSection } from '../explorer/CanvasExplorerCatalog.templates';
import { FlowViewProjectContext, FlowViewDensityContext } from './FlowViewProject';
import { flowViewName } from '@dvt/contracts';
import { resolveViewCopy, type ViewCopy } from './flowViewCopy';
import { useFlowViews, type ViewSession, type FlowViews } from './useFlowViews';
import { FlowViewDialogs } from './FlowViewDialogs';
import styles from './FlowViewExplorer.module.css';

export function FlowViewExplorer({ query }: Readonly<{ query: string }>) {
  const target = useContext(FlowViewProjectContext);
  const density = useContext(FlowViewDensityContext);
  if (!target?.owner.panels.activeCanvasId || !density) return null;
  return <AuthorizedViews target={target} density={density} query={query} />;
}

type Access = Omit<ViewSession, 'principal'> & Readonly<{ query: string }>;
function AuthorizedViews(props: Access) {
  const principal = useAuthorizationStore((state) => state.principalId);
  const permissions = useAuthorizationStore((state) => state.userPermissions);
  if (!principal || !permissions.canBrowseFiles) return null;
  return <ScopedViews {...props} principal={principal} writable={!!permissions.canSaveFiles} />;
}

type SectionProps = ViewSession & Readonly<{ query: string; writable: boolean }>;
function ScopedViews(props: SectionProps) {
  const { layoutKey } = useWorkspaceQueryContext();
  return (
    <ViewSection
      key={JSON.stringify([
        props.principal,
        layoutKey,
        props.target.owner.panels.activeCanvasId,
        props.writable,
      ])}
      {...props}
    />
  );
}

function ViewSection(props: SectionProps) {
  const views = useFlowViews(props);
  const [open, setOpen] = useState(true);
  const copy = resolveViewCopy(useApplicationLanguageStore((state) => state.language));
  const entries = flattenCodeWorkspaceFiles(views.tree.data ?? []).flatMap(({ path }) => {
    const name = flowViewName(path);
    return name && normalizeCatalogueQuery(name).includes(props.query) ? [{ path, name }] : [];
  });
  const action = props.writable ? (
    <button
      className={styles.icon}
      type="button"
      aria-label={copy.save}
      title={copy.save}
      disabled={views.busy}
      onClick={() => {
        setOpen(true);
        views.display({ kind: 'save' });
      }}
    >
      <Save size={15} />
    </button>
  ) : null;
  return (
    <>
      <CanvasExplorerSection
        title={copy.title}
        count={entries.length}
        slot="flow-views"
        open={open}
        onOpenChange={setOpen}
        action={action}
        busy={views.busy}
      >
        {entries.map((entry) => (
          <ViewRow
            key={entry.path}
            {...entry}
            views={views}
            copy={copy}
            writable={props.writable}
          />
        ))}
        <ViewStatus
          views={views}
          copy={copy}
          empty={props.writable && !props.query && !entries.length}
        />
      </CanvasExplorerSection>
      <FlowViewDialogs views={views} copy={copy} />
    </>
  );
}
type RowProps = Readonly<{
  writable: boolean;
  views: FlowViews;
  copy: ViewCopy;
  path: string;
  name: string;
}>;
function ViewRow({ views, copy, name, path, writable }: RowProps) {
  const label = copy.history + ' · ' + name;
  const removeTitle = copy.remove + ' · ' + name;
  return (
    <div className={styles.row}>
      <button
        type="button"
        disabled={views.busy}
        aria-current={views.selected?.path === path}
        onClick={() => void views.open(path)}
      >
        <PanelsTopLeft size={15} />
        <span>{name}</span>
      </button>
      <button
        type="button"
        disabled={views.busy}
        aria-label={label}
        title={label}
        onClick={() => views.display({ kind: 'history', path })}
      >
        <History size={15} />
      </button>
      {writable && (
        <button
          type="button"
          className={styles.remove}
          title={removeTitle}
          data-slot="delete-flow-view"
          aria-label={removeTitle}
          disabled={views.busy}
          onClick={() => void views.prepareRemoval(path)}
        >
          <Trash2 size={15} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
function ViewStatus({
  views,
  copy,
  empty,
}: Pick<RowProps, 'views' | 'copy'> & Readonly<{ empty: boolean }>) {
  const { tree, selected, dialog, message } = views;
  if (tree.isError)
    return (
      <small className={styles.note} role="alert">
        {copy.unavailable}{' '}
        <button type="button" onClick={() => void tree.refetch()}>
          {copy.retry}
        </button>
      </small>
    );
  if (tree.isPending) return <small>{copy.loading}</small>;
  if (!message || dialog) return empty ? <small className={styles.note}>{copy.empty}</small> : null;
  const sha = receipt(message, selected?.revision);
  return (
    <small role="status" className={styles.note}>
      {copy[message]} {sha}
    </small>
  );
}
function receipt(message: string, revision?: string): string | undefined {
  if (message === 'committed' || message === 'version') return revision?.slice(0, 8);
  return undefined;
}
