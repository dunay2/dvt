/** Recover a saved presentation separately, never overwriting a live view. */
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Input } from '../../../components/ui/input';
import { Button } from '../../../components/ui/button';
import { queryKeys } from '../../../queries/queryKeys';
import { useWorkspaceQueryContext } from '../../../queries/workspaceQueries';
import {
  useWorkspaceFileContentCommandPort,
  useWorkspaceFileVersionCommandPort,
} from '../../../services/AppServicesContext';
import { useScopedFileOperation } from '../../code/useScopedFileOperation';
import { flowViewName, flowViewPath } from '../flowViews/flowView';
import { publishFlowView } from '../flowViews/flowViewFiles';
import type { VersionCopy } from './modelVersionCopy';
import styles from './ModelVersions.module.css';

export function ArchivedViews({
  views,
  copy,
}: Readonly<{ views: Record<string, string>; copy: VersionCopy }>) {
  const paths = Object.keys(views);
  const [selected, setSelected] = useState(paths[0] ?? '');
  const [name, setName] = useState('');
  const { scope, layoutKey } = useWorkspaceQueryContext();
  const cache = useQueryClient();
  const writer = useWorkspaceFileContentCommandPort();
  const git = useWorkspaceFileVersionCommandPort();
  const { perform, current, message, setMessage, busy } = useScopedFileOperation<'saved'>(scope);
  const path = flowViewPath(name);
  function save() {
    const content = views[selected];
    if (!path || !content) return;
    void perform(async () => {
      await publishFlowView(
        {
          saveFileContent: (input) => writer.saveFileContent(input),
          commitFileVersion: (input) => git.commitFileVersion(input),
        },
        { scope, path, content, git: false, message: '' }
      );
      await cache.invalidateQueries({
        queryKey: queryKeys.workspace.forLayout(layoutKey).fileTree(),
      });
      if (current()) setMessage('saved');
    });
  }
  return (
    <details>
      <summary>
        {copy.views} ({paths.length})
      </summary>
      <select
        aria-label={copy.views}
        className={styles.select}
        value={selected}
        onChange={(event) => setSelected(event.target.value)}
      >
        {paths.map((file) => (
          <option key={file} value={file}>
            {flowViewName(file)}
          </option>
        ))}
      </select>
      <div className={styles.line}>
        <Input
          placeholder={copy.name}
          aria-label={copy.name}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <Button variant="outline" disabled={!path || busy} onClick={save}>
          {copy.save}
        </Button>
      </div>
      {message && <p role="status">{copy[message]}</p>}
    </details>
  );
}
