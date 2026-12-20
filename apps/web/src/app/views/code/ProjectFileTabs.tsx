/** Only approved paths appear in the strip. CodeView owns selection and durable saves. */
import {
  createContext,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { flattenCodeWorkspaceFiles } from './codeViewFileSelection';

type FileTabs = Readonly<{
  paths: readonly string[];
  active: string;
  select: (path: string) => void;
  close: (path: string) => void;
}>;

export const ProjectFiles = createContext<FileTabs | null>(null);
const PublishFiles = createContext<((files: FileTabs | null) => void) | null>(null);

export function ProjectFileTabsProvider({
  children,
}: Readonly<{ children: ReactNode }>): JSX.Element {
  const [files, publish] = useState<FileTabs | null>(null);
  return (
    <PublishFiles.Provider value={publish}>
      <ProjectFiles.Provider value={files}>{children}</ProjectFiles.Provider>
    </PublishFiles.Provider>
  );
}

export function retainedFilePaths(
  open: readonly string[],
  available: ReadonlySet<string>,
  active: string
): string[] {
  const paths = open.filter((path) => available.has(path));
  if (available.has(active) && !paths.includes(active)) paths.push(active);
  return paths;
}

function adjacent(paths: readonly string[], path: string): string | undefined {
  const index = paths.indexOf(path);
  return paths[index + 1] ?? paths[index - 1];
}

export function useProjectFileTabs(
  active: string | undefined,
  tree: Parameters<typeof flattenCodeWorkspaceFiles>[0],
  request: (path: string, onSelected?: () => void) => Promise<void>
): ReadonlySet<string> {
  const available = useMemo(
    () => new Set(flattenCodeWorkspaceFiles(tree).map((file) => file.path)),
    [tree]
  );
  const publish = useContext(PublishFiles);
  const retained = useRef<readonly string[]>([]);
  useLayoutEffect(() => {
    if (!publish || !active) return;
    if (!available.has(active)) return;
    const paths = retainedFilePaths(retained.current, available, active);
    retained.current = paths;
    const select = (path: string): void => {
      void request(path);
    };
    const close = (path: string): void => {
      if (path !== active) {
        retained.current = retained.current.filter((value) => value !== path);
        publish({ paths: retained.current, active, select, close });
        return;
      }
      const next = adjacent(retained.current, path);
      if (!next) return;
      void request(next, () => {
        retained.current = retained.current.filter((value) => value !== path);
      });
    };
    publish({ paths, active, select, close });
    return () => publish(null);
  }, [active, publish, request, available]);
  return available;
}
