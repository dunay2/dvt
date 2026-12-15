/** Present the SQL buffer with its prepared inputs and Monaco actions. */
import { useEffect, useRef } from 'react';
import {
  MonacoCodeEditor,
  type MonacoCodeEditorMount,
} from '../../../components/monaco/MonacoCodeEditor';
import type { CanonicalNode } from '../../../types/canonical';
import type { resolveModelSqlCopy } from './modelSqlCopy';
import type { useCanvasModelSql } from './useCanvasModelSql';
import { installModelSqlEditorActions } from './modelSqlEditorActions';
import styles from './CanvasModelSqlPanel.module.css';

type CanvasModelSqlState = ReturnType<typeof useCanvasModelSql>;

function CanvasModelSqlInputs({
  inputs,
  copy,
}: Readonly<{
  inputs: NonNullable<CanvasModelSqlState['state']['context']>['inputs'] | undefined;
  copy: ReturnType<typeof resolveModelSqlCopy>;
}>): JSX.Element {
  return (
    <details className={styles.inputs}>
      <summary>
        {copy.inputs} ({inputs?.length ?? 0})
      </summary>
      {inputs?.length === 0 ? <p className={styles.meta}>{copy.noInputs}</p> : null}
      {inputs?.map((input) => (
        <details className={styles.input} key={input.sqlName}>
          <summary>
            <code>{input.sqlName}</code> <span className={styles.meta}>{input.columns.length}</span>
          </summary>
          {input.columns.map((column) => (
            <div className={styles.column} key={column.id}>
              <code>{column.name}</code>
              <span className={styles.meta}>{column.dataType ?? copy.unknown}</span>
            </div>
          ))}
        </details>
      ))}
    </details>
  );
}

export function CanvasModelSqlEditorContents({
  node,
  canvasId,
  scopeKey,
  model,
  copy,
}: Readonly<{
  node: CanonicalNode;
  canvasId: string;
  scopeKey?: string;
  model: CanvasModelSqlState;
  copy: ReturnType<typeof resolveModelSqlCopy>;
}>): JSX.Element {
  const mount = useCanvasModelSqlEditor(model, copy.execute);
  return (
    <div className={styles.body}>
      <MonacoCodeEditor
        ariaLabel={copy.editor}
        loadingLabel={copy.loading}
        language="sql"
        path={`dvt-model-sql:///${encodeURIComponent(scopeKey ?? '')}/${encodeURIComponent(canvasId)}/${encodeURIComponent(node.id)}.sql`}
        value={model.state.sql}
        onChange={model.setSql}
        readOnly={model.pending === 'generate'}
        diagnostics={model.diagnostics}
        onMount={mount}
        containerClassName={styles.editor}
      />
      <CanvasModelSqlInputs inputs={model.state.context?.inputs} copy={copy} />
    </div>
  );
}

function useCanvasModelSqlEditor(
  model: CanvasModelSqlState,
  executeLabel: string
): MonacoCodeEditorMount {
  const current = useRef(model);
  current.current = model;
  const editorActions = useRef<{ dispose: () => void } | null>(null);
  useEffect(() => () => editorActions.current?.dispose(), []);
  const mount: MonacoCodeEditorMount = (editor, monaco) => {
    editorActions.current?.dispose();
    editorActions.current = installModelSqlEditorActions(
      editor,
      monaco,
      () => current.current.state.context?.inputs ?? [],
      () => {
        void current.current.execute();
      },
      executeLabel
    );
  };
  return mount;
}
