/** One shell destination and a fresh editor per authorized user and workspace. */
import { Factory, Pencil, Plus } from 'lucide-react';
import { useSyncExternalStore } from 'react';
import { Button } from '../../components/ui/button';
import type { WorkspaceScope } from '../../ports/sessionContext';
import { useSessionContext } from '../../services/AppServicesContext';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { useAuthorizationStore } from '../../stores/authorizationStore';
import { entityCopy, type EntityCopy } from './entityCopy';
import { EntityDetails } from './EntityDetails';
import { EntityForm } from './EntityForm';
import { entityError, useEntityEditor } from './useEntityEditor';
import styles from './EntitiesView.module.css';

export default function EntitiesView(): JSX.Element {
  const session = useSessionContext();
  const scope = useSyncExternalStore(
    session.subscribeWorkspaceScope,
    session.getWorkspaceScopeSnapshot
  );
  const actor = useAuthorizationStore((state) => state.principalId);
  const language = useApplicationLanguageStore((state) => state.language);
  const scopeKey = JSON.stringify([actor, scope.tenantId, scope.projectId, scope.environmentId]);
  return <Workbench key={scopeKey} scope={scope} scopeKey={scopeKey} copy={entityCopy[language]} />;
}

type Props = Readonly<{ scope: WorkspaceScope; scopeKey: string; copy: EntityCopy }>;
type Editor = ReturnType<typeof useEntityEditor>;

function Workbench({ scope, scopeKey, copy }: Props): JSX.Element {
  const editor = useEntityEditor(scope, scopeKey, copy);
  const { model, draft, open } = editor;
  return (
    <section className={styles.page} aria-label={copy.title}>
      <header className={styles.header}>
        <Factory aria-hidden size={17} />
        <h1>{copy.title}</h1>
        {model.data?.canWrite && !draft && (
          <Button size="sm" onClick={() => open()}>
            <Plus />
            {copy.create}
          </Button>
        )}
      </header>
      {model.isPending && <p role="status">{copy.loading}</p>}
      {model.isError && (
        <p role="alert">
          {entityError(model.error, copy)}
          <Button size="sm" variant="outline" onClick={() => void model.refetch()}>
            {copy.retry}
          </Button>
        </p>
      )}
      {model.isSuccess && <Workspace editor={editor} copy={copy} />}
    </section>
  );
}

function Workspace({
  editor,
  copy,
}: Readonly<{ editor: Editor; copy: EntityCopy }>): JSX.Element | null {
  const { model, draft, selected, open, save } = editor;
  const data = model.data;
  if (!data) return null;
  return (
    <div className={styles.layout}>
      {data.entities.length > 0 && (
        <nav aria-label={copy.title}>
          {data.entities.map((record) => (
            <button
              type="button"
              key={record.definition.id}
              aria-current={
                record.definition.id === (draft?.definition.id ?? selected?.definition.id)
              }
              onClick={() => open(record)}
              disabled={save.isPending}
            >
              <strong>{record.definition.name}</strong>
              <span>{record.definition.grain}</span>
            </button>
          ))}
        </nav>
      )}
      <div className={styles.content}>
        {!data.canWrite && <p>{copy.readonly}</p>}
        {save.isSuccess && <p role="status">{copy.saved}</p>}
        {draft ? (
          <EntityForm
            editor={editor}
            definition={draft.definition}
            sources={data.sources}
            copy={copy}
          />
        ) : (
          <RecordView editor={editor} copy={copy} />
        )}
      </div>
    </div>
  );
}

function RecordView({ editor, copy }: Readonly<{ editor: Editor; copy: EntityCopy }>): JSX.Element {
  const { selected, model, edit } = editor;
  if (!selected)
    return (
      <div className={styles.empty}>
        <Factory size={36} aria-hidden />
        <h2>{copy.empty}</h2>
        <p>{copy.example}</p>
      </div>
    );
  return (
    <>
      <div className={styles.row}>
        <h2>{selected.definition.name}</h2>
        {model.data?.canWrite && (
          <Button size="sm" variant="outline" onClick={edit}>
            <Pencil />
            {copy.edit}
          </Button>
        )}
      </div>
      <EntityDetails record={selected} sources={model.data?.sources ?? []} copy={copy} />
    </>
  );
}
