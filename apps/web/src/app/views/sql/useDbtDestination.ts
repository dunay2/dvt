/** Resolve only current and authorized dbt project configurations. */
import { useState } from 'react';
import { isSha256HexString, type WorksheetDbtModelRequest } from '@dvt/contracts';
import { sha256HexUtf8 } from '@dvt/crypto';
import type { FileContent } from '../../ports/workspace';
import {
  useWorkspaceFileContentQuery,
  useWorkspaceFileTreeQuery,
} from '../../queries/workspaceQueries';
import { flattenCodeWorkspaceFiles } from '../code/codeViewFileSelection';
type Destination = Omit<WorksheetDbtModelRequest, 'requestId' | 'sql' | 'name'>;
function confirmedDestination(
  file: FileContent | undefined,
  path: string | undefined
): Destination | undefined {
  if (!file || file.path !== path) return;
  const resolution = file.authoringAuthority;
  if (resolution?.kind !== 'resolved') return;
  const { authority, canvasId } = resolution.binding;
  if (authority.kind !== 'dbt-project-files') return;
  const digest = sha256HexUtf8(file.content);
  if (digest !== file.contentSha256 || !isSha256HexString(digest)) return;
  return { configSha256: digest, canvasId, projectRoot: authority.projectRoot };
}

function selectedPath(configs: readonly { path: string }[], selection?: string) {
  const match = configs.find((config) => config.path === selection);
  return match?.path ?? (configs.length === 1 ? configs[0]?.path : undefined);
}

export function useDbtDestination(enabled: boolean) {
  const tree = useWorkspaceFileTreeQuery({ enabled });
  const configs = flattenCodeWorkspaceFiles(tree.data ?? []).filter(
    (entry) => entry.name === 'dbt_project.yml'
  );
  const [selection, select] = useState<string>();
  const configPath = enabled ? selectedPath(configs, selection) : undefined;
  const config = useWorkspaceFileContentQuery(configPath);
  const loading = tree.isFetching || config.isFetching;
  const target =
    tree.isSuccess && !loading && config.isSuccess
      ? confirmedDestination(config.data, configPath)
      : undefined;
  return { configs, configPath, select, target, loading };
}
