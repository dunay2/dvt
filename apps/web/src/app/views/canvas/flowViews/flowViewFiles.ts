/** Publish a scoped working copy, then commit exactly its acknowledged digest. */
import { sha256HexUtf8 } from '@dvt/crypto';
import type {
  IWorkspaceFilesQueryPort,
  IWorkspaceFileContentCommandPort,
  IWorkspaceFileVersionCommandPort,
  WorkspaceFileVersionScope,
} from '../../../ports/workspace';
import { flowViewName, readFlowView } from '@dvt/contracts';

type PublishPorts = IWorkspaceFileContentCommandPort & IWorkspaceFileVersionCommandPort;
export type ViewPublication = Readonly<{
  path: string;
  content: string;
  previous?: string;
  scope: WorkspaceFileVersionScope;
  git: boolean;
  message: string;
}>;
export type PublishedView = Readonly<{ digest: string; commit?: string | null }>;

export async function readProjectView(
  reader: IWorkspaceFilesQueryPort,
  path: string,
  scope: WorkspaceFileVersionScope
) {
  if (!flowViewName(path)) throw new Error('Invalid view path');
  const file = await reader.getFileContent(path);
  if (file.path !== path || file.contentSha256 !== sha256HexUtf8(file.content))
    throw new Error('Unconfirmed view');
  return { view: readFlowView(file.content, scope), digest: file.contentSha256, path };
}
export async function publishFlowView(
  ports: PublishPorts,
  input: ViewPublication
): Promise<PublishedView> {
  const { path, content, previous, scope } = input;
  if (!flowViewName(path)) throw new Error('Invalid view path');
  readFlowView(content, scope);
  const receipt = await ports.saveFileContent({
    path,
    content,
    expectedRevision: previous ? { kind: 'content_sha256', value: previous } : { kind: 'absent' },
  });
  const digest = sha256HexUtf8(content);
  if (receipt.path !== path || receipt.contentSha256 !== digest)
    throw new Error('Unconfirmed view save');
  if (!input.git) return { digest };
  return { digest, commit: await commitView(ports, input, digest) };
}

async function commitView(
  ports: PublishPorts,
  { path, scope, message }: ViewPublication,
  digest: string
): Promise<string | null> {
  try {
    const result = await ports.commitFileVersion({
      scope,
      path,
      expectedContentSha256: digest,
      ...(message.trim() ? { message: message.trim() } : {}),
    });
    if (result.kind === 'committed' && /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(result.commitSha))
      return result.commitSha;
  } catch {
    // The working copy already exists. The caller must report partial success.
  }
  return null;
}
