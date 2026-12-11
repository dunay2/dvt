/** Present the first Model before it has a canonical graph identity. */
import { useId } from 'react';
import { Database, Workflow } from 'lucide-react';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { useApplicationLanguageStore } from '../../../stores/applicationLanguageStore';
import type { CanvasShellLayout, CanvasShellOpenDataRegistryCommand } from '../canvasShell.types';
import type { useCanvasFirstModelDraft } from './useCanvasFirstModelDraft';
import styles from './CanvasFirstModelDraft.module.css';

const copyByLanguage = {
  en: {
    title: 'Untitled model',
    name: 'Model name',
    addSource: 'Add source',
    inputs: 'Model inputs',
    incorporate: 'Add to project',
  },
  es: {
    title: 'Modelo sin título',
    name: 'Nombre del modelo',
    addSource: 'Añadir fuente',
    inputs: 'Entradas del modelo',
    incorporate: 'Incorporar al proyecto',
  },
};

function CanvasFirstModelDraft({
  session,
  openSourceImport,
}: Readonly<{
  session: ReturnType<typeof useCanvasFirstModelDraft>;
  openSourceImport?: CanvasShellOpenDataRegistryCommand;
}>): JSX.Element | null {
  const language = useApplicationLanguageStore((state) => state.language);
  const copy = language.startsWith('es') ? copyByLanguage.es : copyByLanguage.en;
  const headingId = useId();
  const nameId = useId();
  const { draft, rename, incorporate, sources, retainImportedSources } = session;
  if (draft == null) return null;
  const name = draft.name.trim() || copy.title;
  return (
    <section
      aria-labelledby={headingId}
      className={styles.surface}
      data-slot="canvas-first-model-draft"
    >
      <div className={styles.content}>
        <h2 id={headingId} className={styles.title}>
          <Workflow aria-hidden="true" />
          {name}
        </h2>
        <label htmlFor={nameId} className={styles.label}>
          {copy.name}
        </label>
        <Input
          id={nameId}
          data-slot="canvas-first-model-name"
          value={draft.name}
          disabled={draft.admittedId != null}
          placeholder={copy.title}
          onChange={(event) => rename(event.currentTarget.value)}
        />
        {sources.length > 0 && (
          <ul aria-label={copy.inputs} className={styles.inputs}>
            {sources.map((source) => (
              <li key={source.id}>{source.name}</li>
            ))}
          </ul>
        )}
        <div className={styles.actions}>
          <Button
            type="button"
            size="sm"
            disabled={openSourceImport == null || draft.admittedId != null}
            data-slot="canvas-first-model-add-source"
            onClick={() =>
              openSourceImport?.({
                intent: 'import-sources',
                requireColumns: true,
                onGraphSourcesImported: retainImportedSources,
              })
            }
          >
            <Database aria-hidden="true" />
            {copy.addSource}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={incorporate == null}
            onClick={() => incorporate?.(name)}
          >
            {copy.incorporate}
          </Button>
        </div>
      </div>
    </section>
  );
}

export function withCanvasFirstModelDraft(
  layout: CanvasShellLayout,
  session: ReturnType<typeof useCanvasFirstModelDraft>,
  visible: boolean,
  openSourceImport?: CanvasShellOpenDataRegistryCommand
): CanvasShellLayout {
  if (!visible || session.draft == null) return layout;
  return {
    ...layout,
    centerSurface: <CanvasFirstModelDraft session={session} openSourceImport={openSourceImport} />,
    centerSurfaceVisible: true,
    contextualWorkbench: undefined,
    inspectorPanelVisible: false,
  };
}
