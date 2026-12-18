/** Owned concern: render Templates route slots for the selected project recipe.
 * Generated SQL, project file writes and model references each have their own authority.
 */
import { FilePlus2, Pencil, Eye } from 'lucide-react';
import { useRef } from 'react';
import { Button } from '../../components/ui/button';
import type { WorkspaceScope } from '../../ports/sessionContext';
import type { ApplicationLanguage } from '../../stores/applicationLanguageStore';
import { FileCreationDialog } from '../code/FileCreationDialog';
import { resolveCodeFileCreationCopy } from '../code/codeViewCopy';
import { templateOutputPath } from './templateOutput';
import { useWorkspaceFileCreation } from '../code/useWorkspaceFileCreation';
import {
  resolveExecutionTemplatePreview,
  resolveTemplateSourceParameters,
} from './templatesViewModel';
import { GeneratedSourcePanel } from './TemplateMonacoPreviewPanel';
import { acceptsProjectModel } from './templateParameters';
import { templatesCopy } from './templatesCopy';
import { TemplateParameterForm } from './TemplateParameterForm';
import { TemplateLibrary } from './TemplateLibrary';
import { TemplateModelPicker } from './TemplateModelPicker';
import { TemplateSourceEditor, type TemplateSourceHandle } from './TemplateSourceEditor';
import { useTemplateAuthoring, type TemplateAuthoring } from './useTemplateAuthoring';
import { useTemplateProjectModels } from './useTemplateProjectModels';
import styles from './templatesPresentation.module.css';

export function TemplatesRouteWorkbench({
  scope,
  language,
}: {
  scope: WorkspaceScope;
  language: ApplicationLanguage;
}) {
  const copy = templatesCopy(language);
  const author = useTemplateAuthoring(scope, language, copy);
  const project = useTemplateProjectModels(
    [scope.tenantId, scope.projectId, scope.environmentId].join('::')
  );
  const create = useWorkspaceFileCreation('.', scope, (path) =>
    author.setNotice(copy.newFile + ' · ' + path)
  );
  const { editor, insert, focusField, parameters } = useReferenceInsertion(
    author,
    copy.choosePosition
  );
  const exportButton = useRef<HTMLButtonElement>(null);
  const preview = resolveExecutionTemplatePreview(
    author.template,
    author.draft.values,
    author.draft.source
  );
  function createOutput() {
    if (preview.kind !== 'ready') return;
    create.begin({
      path: templateOutputPath(author.template, preview.exportFileName, project.projectRoot),
      content: preview.source,
    });
  }
  return (
    <div data-slot="templates-workbench" className={styles.workbench}>
      <TemplateLibrary
        copy={copy}
        language={language}
        selected={author.selected}
        paths={author.paths}
        pagination={author.pagination}
        onSelect={(id) => void author.select(id)}
      >
        <TemplateModelPicker
          copy={copy}
          models={project.models}
          referenceStyle={author.template.referenceStyle}
          onInsert={insert}
          onInspectModel={() => void author.select('inspect-relation')}
          loading={project.loading}
          unavailable={project.unavailable}
        />
      </TemplateLibrary>
      <div className={styles.content}>
        <TemplateParameterForm
          selectedTemplate={{ ...author.template, parameters }}
          parameterValues={author.draft.values}
          onParameterChange={author.parameter}
          preview={preview}
          onRelationFocus={focusField}
        />
        <div className={styles.output}>
          <TemplateActions
            author={author}
            copy={copy}
            button={exportButton}
            ready={preview.kind === 'ready'}
            createOutput={createOutput}
          />
          {author.edit ? (
            <TemplateSourceEditor key={author.selected} ref={editor} author={author} copy={copy} />
          ) : (
            <GeneratedSourcePanel selectedTemplate={author.template} preview={preview} />
          )}
          {preview.errors
            .filter((e) => e.parameterId === 'source')
            .map((e) => (
              <p role="alert" key={e.parameterId} className={styles.fieldError}>
                {e.message}
              </p>
            ))}
        </div>
      </div>
      <FileCreationDialog
        controller={create}
        copy={resolveCodeFileCreationCopy(language)}
        onReturnFocus={() => exportButton.current?.focus()}
      />
    </div>
  );
}

function useReferenceInsertion(author: TemplateAuthoring, choosePosition: string) {
  const editor = useRef<TemplateSourceHandle>(null);
  const fieldTarget = useRef<{ recipe: string; field: string } | null>(null);
  const parameters = resolveTemplateSourceParameters(author.template, author.draft.source);
  function focusField(field: string) {
    fieldTarget.current = { recipe: author.selected, field };
  }
  function insert(reference: string) {
    if (author.busy) return;
    if (author.edit && editor.current) return editor.current.insert(reference);
    const active = fieldTarget.current;
    const preferred = active?.recipe === author.selected ? active.field : undefined;
    const destinations = parameters.filter(acceptsProjectModel);
    const field = destinations.find((p) => p.id === preferred) ?? destinations[0];
    if (field) return author.parameter(field.id, reference);
    author.setNotice(choosePosition);
    author.setEdit(true);
  }
  return { editor, insert, focusField, parameters };
}

function TemplateActions({
  author,
  copy,
  button,
  ready,
  createOutput,
}: Readonly<{
  author: TemplateAuthoring;
  copy: ReturnType<typeof templatesCopy>;
  button: React.Ref<HTMLButtonElement>;
  ready: boolean;
  createOutput: () => void;
}>) {
  return (
    <>
      <div className={styles.actions}>
        <Button
          size="sm"
          variant="outline"
          disabled={author.busy}
          onClick={() => author.setEdit(!author.edit)}
        >
          {author.edit ? <Eye /> : <Pencil />}
          {author.edit ? copy.preview : copy.edit}
        </Button>
        <Button size="sm" ref={button} disabled={author.busy || !ready} onClick={createOutput}>
          <FilePlus2 />
          {copy.create}
        </Button>
      </div>
      {(author.notice || author.busy) && (
        <p role="status" className={styles.helper}>
          {author.notice || copy.loading}
        </p>
      )}
    </>
  );
}
