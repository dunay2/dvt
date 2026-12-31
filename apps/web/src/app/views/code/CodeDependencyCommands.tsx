/** Connect a synchronized project file to the current workbench inspection command. */
import { useContext, useLayoutEffect, useMemo } from 'react';
import { Button } from '../../components/ui/button';
import { CodeDependencyNavigation, type CodeDependencySubject } from './CodeDependencyNavigation';
import type { CodeInlineReferenceDetail } from './codeInlineReferences';
import { resolveCodeSelectedModel } from './codeProjectResource';
import type { useWorkspaceFileEditorSession } from './useWorkspaceFileEditorSession';
import type { CodeInlineReferenceState } from './useCodeInlineReferences';

type Source = Readonly<{
  files?: ReadonlySet<string>;
  session: ReturnType<typeof useWorkspaceFileEditorSession>;
  state: CodeInlineReferenceState;
}>;

function currentFile({ context, acceptedFile, workingTree }: Source['session']) {
  if (context.status !== 'ready' || !acceptedFile || !context.project) return;
  if (workingTree.phase !== 'synchronized' || workingTree.value !== acceptedFile.content) return;
  if (acceptedFile.language.toLowerCase() !== 'sql' || workingTree.filePath !== acceptedFile.path)
    return;
  return { path: acceptedFile.path, project: context.project };
}

function useDependencySubject({ files, session, state }: Source) {
  const { path, project } = currentFile(session) ?? {};
  const references = state.kind === 'ready' ? state.details : undefined;
  return useMemo<CodeDependencySubject | undefined>(() => {
    if (!project || !path) return;
    if (!files?.has(path)) return;
    if (!resolveCodeSelectedModel(project, path)) return;
    return { project, path, files, references: references ?? [] };
  }, [project, path, files, references]);
}

export function CodeDependencyCommand({
  label,
  ...source
}: Source & Readonly<{ label: string }>): JSX.Element | null {
  const navigation = useContext(CodeDependencyNavigation);
  const subject = useDependencySubject(source);
  useLayoutEffect(() => {
    if (subject) return navigation?.connect(subject);
  }, [navigation, subject]);
  if (!navigation || !subject) return null;
  return (
    <Button
      type="button"
      size="sm"
      variant="ghost"
      className="transition-colors"
      data-slot="code-show-dependencies"
      onClick={() => navigation.inspect()}
    >
      {label}
    </Button>
  );
}

export function CodeReferenceCommand({
  reference,
  label,
}: Readonly<{ reference: CodeInlineReferenceDetail; label: string }>): JSX.Element | null {
  const navigation = useContext(CodeDependencyNavigation);
  if (!navigation) return null;
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className="transition-colors"
      data-slot="code-reveal-reference"
      onClick={() => navigation.inspect(reference)}
    >
      {label}
    </Button>
  );
}
