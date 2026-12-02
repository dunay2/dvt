/** Keep editable Model SQL and the expanded database execution plan in their own namespaces. */
import { useState, type ContextType, type ReactNode } from 'react';
import { Pencil } from 'lucide-react';
import { inspectorVisualClasses } from '../../../components/inspector/inspectorVisualTokens';
import { Button } from '../../../components/ui/button';
import type { ApplicationLanguage } from '../../../stores/applicationLanguageStore';
import type { CanvasModelSqlEditorAction } from './CanvasModelSqlEditorAction';
import { resolveModelSqlCopy } from './modelSqlCopy';

export function CanvasModelSqlInspectionViews({
  editor,
  language,
  label,
  inspect,
  children,
}: Readonly<{
  editor: NonNullable<ContextType<typeof CanvasModelSqlEditorAction>>;
  language: ApplicationLanguage;
  label: string;
  inspect: () => void;
  children: ReactNode;
}>) {
  const copy = resolveModelSqlCopy(language);
  const [view, setView] = useState<'idle' | 'model' | 'execution'>('idle');
  function openEditor(): void {
    setView('model');
    editor.open();
  }
  function showExecution(): void {
    setView('execution');
    inspect();
  }
  return (
    <>
      <label className={inspectorVisualClasses.inspectorLabel}>
        <span>{label}</span>
        <select
          className={inspectorVisualClasses.inspectorSelectInput}
          data-slot="canvas-model-sql-view"
          value={view === 'execution' ? view : 'model'}
          onChange={(event) => {
            if (event.currentTarget.value === 'execution') showExecution();
            else openEditor();
          }}
        >
          <option value="model">{copy.editor}</option>
          <option value="execution">{copy.executionSql}</option>
        </select>
      </label>
      {view === 'execution' ? (
        children
      ) : (
        <>
          <div className={inspectorVisualClasses.inspectorActions}>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              data-slot="canvas-model-sql-edit"
              aria-controls={editor.panelId}
              aria-expanded={editor.expanded}
              onClick={openEditor}
            >
              <Pencil
                aria-hidden="true"
                className={inspectorVisualClasses.inspectorFieldInclusionIcon}
              />
              {copy.edit}
            </Button>
          </div>
          {view === 'model' || editor.expanded ? (
            <div ref={editor.setInspectionHost} data-slot="canvas-model-prepared-source" />
          ) : null}
        </>
      )}
    </>
  );
}
