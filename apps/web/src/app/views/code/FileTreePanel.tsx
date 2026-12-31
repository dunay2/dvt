/** Owned concern: render the passive file tree and injected explorer commands with common visual tokens. */
import { ChevronDown, ChevronRight, File, Folder } from 'lucide-react';
import { useId, useLayoutEffect, useState, type ReactNode } from 'react';

import type { WorkspaceFileEntry } from '../../ports/workspace';
import { cn } from '../../components/ui/utils';
import styles from './FileTreePanel.module.css';

type FileTreePanelProps = {
  readonly title: string;
  readonly tree: WorkspaceFileEntry[];
  readonly selectedPath?: string;
  readonly onSelect: (entry: WorkspaceFileEntry) => void;
  readonly onSelectDirectory?: (path: string) => void;
  readonly headerActions?: ReactNode;
  readonly stateMessage?: ReactNode;
};

type EntryProps = Readonly<{
  entry: WorkspaceFileEntry;
  depth: number;
  selectedPath?: string;
  onSelect: (entry: WorkspaceFileEntry) => void;
  onSelectDirectory?: (path: string) => void;
}>;

function FileTreeNode(props: EntryProps): JSX.Element {
  const { entry, selectedPath, depth, onSelect } = props;
  const selected = entry.path === selectedPath;
  const common = {
    'data-slot': 'code-workspace-file-entry',
    'data-workspace-path': entry.path,
    'data-depth': Math.min(depth, 3),
    title: entry.path,
    className: cn(styles.entry, selected && styles.selected),
  };
  if (entry.kind === 'directory') return <DirectoryNode {...props} buttonProps={common} />;
  return (
    <div>
      <button
        type="button"
        {...common}
        aria-current={selected ? 'page' : undefined}
        onClick={() => onSelect(entry)}
      >
        <File aria-hidden="true" className={cn(styles.icon, styles.fileIcon)} />
        <span className={styles.name}>{entry.name}</span>
      </button>
    </div>
  );
}

function DirectoryNode({
  entry,
  depth,
  selectedPath,
  onSelect,
  onSelectDirectory,
  buttonProps,
}: EntryProps &
  Readonly<{
    buttonProps: Readonly<Record<string, string | number>>;
  }>): JSX.Element {
  const [expanded, setExpanded] = useState(true);
  const childrenId = useId();
  useLayoutEffect(() => {
    if (selectedPath?.startsWith(entry.path + '/')) setExpanded(true);
  }, [selectedPath, entry.path]);
  const Arrow = expanded ? ChevronDown : ChevronRight;
  return (
    <div>
      <button
        type="button"
        {...buttonProps}
        aria-expanded={expanded}
        aria-controls={childrenId}
        onClick={() => {
          setExpanded((prev) => !prev);
          onSelectDirectory?.(entry.path);
        }}
      >
        <Arrow aria-hidden="true" className={styles.icon} />
        <Folder aria-hidden="true" className={cn(styles.icon, styles.folderIcon)} />
        <span className={styles.name}>{entry.name}</span>
      </button>
      <div id={childrenId} hidden={!expanded}>
        {entry.children?.map((child) => (
          <FileTreeNode
            key={child.path}
            entry={child}
            depth={depth + 1}
            selectedPath={selectedPath}
            onSelect={onSelect}
            onSelectDirectory={onSelectDirectory}
          />
        ))}
      </div>
    </div>
  );
}

export default function FileTreePanel({
  title,
  tree,
  selectedPath,
  onSelect,
  onSelectDirectory,
  headerActions,
  stateMessage,
}: FileTreePanelProps) {
  return (
    <div className={styles.panel}>
      <div className={styles.header}>
        <span className={styles.heading}>{title}</span>
        {headerActions}
      </div>
      {stateMessage ??
        tree.map((entry) => (
          <FileTreeNode
            key={entry.path}
            entry={entry}
            depth={0}
            selectedPath={selectedPath}
            onSelect={onSelect}
            onSelectDirectory={onSelectDirectory}
          />
        ))}
    </div>
  );
}
