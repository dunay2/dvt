import { ProjectEditDialog } from './ProjectEditDialog';
/** Save only the workspace revision opened by the operator, with explicit conflict recovery. */
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Input } from '../../components/ui/input';
import { Textarea } from '../../components/ui/textarea';
import type { FileContent } from '../../ports/workspace';
import { queryKeys } from '../../queries/queryKeys';
import {
  useSessionContext,
  useWorkspaceFileContentCommandPort,
} from '../../services/AppServicesContext';
import { resolveCodeFileCreationFailure } from '../code/codeWorkbenchErrorModel';
import { documentPath } from './projectArtifactFiles';
import type { ProjectManagementCopy } from './projectManagementCopy';

type Props = Readonly<{
  file?: FileContent;
  copy: ProjectManagementCopy;
  onClose: () => void;
  onSaved: (path: string) => void;
}>;

function useProjectFileSave(
  file: FileContent | undefined,
  destination: string | null,
  text: string,
  onSaved: Props['onSaved'],
  copy: ProjectManagementCopy
) {
  const cache = useQueryClient();
  const session = useSessionContext();
  const [scope] = useState(() => session.getWorkspaceScopeSnapshot());
  const writer = useWorkspaceFileContentCommandPort();
  return async function save(): Promise<string | undefined> {
    if (!destination || session.getWorkspaceScopeSnapshot() !== scope)
      return copy.artifactForbidden;
    try {
      const receipt = await writer.saveFileContent({
        path: destination,
        content: text,
        expectedRevision: file
          ? { kind: 'content_sha256', value: file.contentSha256 }
          : { kind: 'absent' },
      });
      if (receipt.path !== destination) throw new Error('Unconfirmed workspace file receipt');
      const keys = queryKeys.workspace.forLayout(
        [scope.tenantId, scope.projectId, scope.environmentId].join('::')
      );
      await Promise.all([
        cache.invalidateQueries({ queryKey: keys.fileTree() }),
        cache.invalidateQueries({ queryKey: keys.fileContent(destination) }),
      ]);
      if (session.getWorkspaceScopeSnapshot() === scope) onSaved(destination);
      return undefined;
    } catch (cause) {
      const failure = resolveCodeFileCreationFailure(cause);
      const messages = {
        conflict: copy.artifactConflict,
        forbidden: copy.artifactForbidden,
        unavailable: copy.saveFailed,
      };
      return messages[failure];
    }
  };
}

export function ProjectArtifactEditor({ file, copy, onClose, onSaved }: Props): JSX.Element {
  const initialPath = file?.path ?? '';
  const initialText = file?.content ?? '';
  const [path, setPath] = useState(initialPath);
  const [text, setText] = useState(initialText);
  const dirty = text !== initialText || path !== initialPath;
  const destination = file?.path ?? documentPath(path);

  const save = useProjectFileSave(file, destination, text, onSaved, copy);
  return (
    <ProjectEditDialog
      copy={copy}
      title={file ? copy.editFile : copy.newDocument}
      context={file?.path ?? copy.newDocumentPath}
      dirty={dirty}
      valid={destination != null}
      onClose={onClose}
      onSave={save}
    >
      {!file && (
        <label>
          {copy.filePath}
          <Input
            value={path}
            placeholder="docs/README.md"
            onChange={(e) => setPath(e.target.value)}
            required
          />
        </label>
      )}
      <label>
        {copy.fileContents}
        <Textarea value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} />
      </label>
    </ProjectEditDialog>
  );
}
