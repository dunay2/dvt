/** Owned concern: bind Monaco Editor as the shared code surface for viewer and local editor modes. */
import Editor, { useMonaco } from '@monaco-editor/react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { editor } from 'monaco-editor';

import type { MonacoCodeDiagnostic, MonacoCodeEditorMount } from './MonacoCodeEditor';
import {
  attachMonacoInlineReferences,
  type MonacoInlineReferences,
} from './monacoInlineReferences';
import { DEFAULT_MONACO_CONTAINER_CLASS_NAME } from './MonacoViewerFallback';
import { configureMonacoLocalWorkers } from './monacoLocalWorkers';
import {
  configureMonacoVisualTheme,
  createMonacoCodeOptions,
  monacoTheme,
} from './monacoVisualTokens';

export type MonacoCodeSurfaceProps = Readonly<{
  ariaLabel: string;
  containerClassName?: string;
  language: string;
  onChange?: (value: string) => void;
  path?: string;
  readOnly?: boolean;
  value: string;
  diagnostics?: readonly MonacoCodeDiagnostic[];
  onMount?: MonacoCodeEditorMount;
  inlineReferences?: MonacoInlineReferences;
  onInspectReference?: (id: string) => void;
}>;

configureMonacoLocalWorkers();
const EMPTY_DIAGNOSTICS: readonly MonacoCodeDiagnostic[] = [];

type MountedEditor = Readonly<{
  instance: editor.IStandaloneCodeEditor;
  api: typeof import('monaco-editor');
}>;

function emptyModelForPath(
  { instance, api }: MountedEditor,
  path: string | undefined
): editor.ITextModel | null {
  const model = instance.getModel();
  if (!model || model.getValueLength() !== 0) return null;
  if (model.canUndo() || model.canRedo()) return null;
  if (path && model.uri.toString() !== api.Uri.parse(path).toString()) return null;
  return model;
}

/** React's Monaco binding inserts late content with executeEdits, using the initially empty model's EOL. */
function useInitialLineEnding(
  mounted: MountedEditor | null,
  path: string | undefined,
  value: string
): void {
  const eol = /\r?\n/.exec(value)?.[0];
  useLayoutEffect(() => {
    if (!mounted || !eol) return;
    const model = emptyModelForPath(mounted, path);
    if (!model || model.getEOL() === eol) return;
    const sequence = mounted.api.editor.EndOfLineSequence;
    model.setEOL(eol === '\n' ? sequence.LF : sequence.CRLF);
  }, [mounted, path, eol]);
}

export default function MonacoCodeSurface({
  ariaLabel,
  containerClassName = DEFAULT_MONACO_CONTAINER_CLASS_NAME,
  language,
  onChange,
  path,
  readOnly = true,
  value,
  diagnostics = EMPTY_DIAGNOSTICS,
  onMount,
  inlineReferences,
  onInspectReference,
}: MonacoCodeSurfaceProps) {
  const isReadOnly = readOnly;
  const monaco = useMonaco();
  const [mounted, setMounted] = useState<MountedEditor | null>(null);
  useInitialLineEnding(mounted, path, isReadOnly ? '' : value);
  const inspectRef = useRef(onInspectReference);
  useEffect(() => {
    inspectRef.current = onInspectReference;
  }, [onInspectReference]);
  const inspectReference = useCallback((id: string) => inspectRef.current?.(id), []);
  const mountSurface = useCallback<MonacoCodeEditorMount>(
    (instance, api) => {
      setMounted({ instance, api });
      if (!isReadOnly) onMount?.(instance, api);
    },
    [isReadOnly, onMount]
  );
  useEffect(() => {
    if (mounted === null || inlineReferences === undefined) return;
    return attachMonacoInlineReferences(
      mounted.instance,
      mounted.api,
      inlineReferences,
      inspectReference
    ).dispose;
  }, [inlineReferences, inspectReference, mounted]);

  useEffect(() => {
    if (monaco == null || path == null) return;
    const modelUri = monaco.Uri.parse(path);
    const applyDiagnostics = (model: editor.ITextModel) => {
      monaco.editor.setModelMarkers(
        model,
        'dvt-postgres-sql-readiness',
        diagnostics.map((diagnostic) => {
          const start = model.getPositionAt(diagnostic.startOffset ?? 0);
          const end = model.getPositionAt(
            Math.max(diagnostic.startOffset ?? 0, diagnostic.endOffset ?? 1)
          );
          return {
            severity: monaco.MarkerSeverity.Error,
            message: diagnostic.message,
            startLineNumber: start.lineNumber,
            startColumn: start.column,
            endLineNumber: end.lineNumber,
            endColumn: end.column,
          };
        })
      );
    };
    const currentModel = monaco.editor.getModel(modelUri);
    if (currentModel != null) {
      applyDiagnostics(currentModel);
    }
    const modelSubscription = monaco.editor.onDidCreateModel((model) => {
      if (model.uri.toString() === modelUri.toString()) {
        applyDiagnostics(model);
      }
    });
    return () => {
      modelSubscription.dispose();
      const model = monaco.editor.getModel(modelUri);
      if (model != null) {
        monaco.editor.setModelMarkers(model, 'dvt-postgres-sql-readiness', []);
      }
    };
  }, [diagnostics, monaco, path, value]);

  return (
    <div
      className={containerClassName}
      data-testid={isReadOnly ? 'monaco-code-viewer' : 'monaco-code-editor'}
    >
      <Editor
        beforeMount={configureMonacoVisualTheme}
        onMount={mountSurface}
        height="100%"
        language={language}
        onChange={
          isReadOnly
            ? undefined
            : (nextValue, event) => {
                if (event?.isEolChange && nextValue === '') return;
                onChange?.(
                  value.startsWith('\uFEFF') && !nextValue?.startsWith('\uFEFF')
                    ? `\uFEFF${nextValue ?? ''}`
                    : (nextValue ?? '')
                );
              }
        }
        options={createMonacoCodeOptions({ ariaLabel, readOnly: isReadOnly })}
        path={path}
        theme={monacoTheme}
        value={value.startsWith('\uFEFF') ? value.slice(1) : value}
      />
    </div>
  );
}
