/** Remove only a validated working copy of a named Flow view, at the confirmed revision. */
import { flowViewName, readFlowView } from '@dvt/contracts';

import {
  InvalidWorkspacePathError,
  type DeleteWorkspaceFileContentInput,
  type IWorkspaceFileRepository,
  type WorkspaceFileContent,
  type WorkspaceStorageScope,
} from '../ports/workspaceFiles.js';

type ViewRepository = Pick<IWorkspaceFileRepository, 'getFileContent' | 'deleteFileContent'>;
type Removal =
  | Readonly<{ kind: 'conflict' }>
  | Readonly<{ kind: 'deleted'; path: string; contentSha256: string }>;

function assertWorkingCopy(file: WorkspaceFileContent, scope: WorkspaceStorageScope): void {
  try {
    readFlowView(file.content, scope);
  } catch {
    // A view path alone cannot authorize removal of unrelated JSON.
    throw new InvalidWorkspacePathError(file.path);
  }
}

export class DeleteFlowViewUseCase {
  public constructor(private readonly files: ViewRepository) {}
  public async execute(
    scope: WorkspaceStorageScope,
    input: DeleteWorkspaceFileContentInput
  ): Promise<Removal> {
    const { path, expectedRevision } = input;
    if (!flowViewName(path)) throw new InvalidWorkspacePathError(path);
    const file = await this.files.getFileContent(scope, path);
    if (file.path !== path) throw new InvalidWorkspacePathError(path);
    if (file.contentSha256 !== expectedRevision.value) return { kind: 'conflict' };
    assertWorkingCopy(file, scope);
    const result = await this.files.deleteFileContent(scope, input);
    if (result.kind !== 'deleted') return { kind: 'conflict' };
    return { kind: 'deleted', path, contentSha256: file.contentSha256 };
  }
}
