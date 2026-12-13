/** Project the file editor's admitted paths as Canvas documents. */
import { useContext } from 'react';
import { ProjectFiles } from '../code/ProjectFileTabs';
import { resolveCodeViewCopy } from '../code/codeViewCopy';
import type { ApplicationLanguage } from '../../stores/applicationLanguageStore';
import { canvasWorkspaceTabs } from './canvasWorkspaceTabs';
import type { CanvasWorkspaceMenuContribution } from './canvasWorkspaceMenuContributionStore';

type CodeTab = CanvasWorkspaceMenuContribution['codeTab'];

function fileIdentity(path?: string): string {
  return path ? 'file:' + path : 'code';
}

function closeCommand(
  code: NonNullable<CodeTab>,
  files: React.ContextType<typeof ProjectFiles>,
  path?: string
) {
  if (!files || !path) return code.onClose;
  if (files.paths.length === 1) return code.onClose;
  return () => files.close(path);
}

export function useCanvasFileTabs(
  code: CodeTab,
  closeLabel: string,
  language: ApplicationLanguage
) {
  const files = useContext(ProjectFiles);
  const active = fileIdentity(files?.active);
  const paths = files?.paths ?? [undefined];
  const tabs = code
    ? paths.map((path) => {
        const key = fileIdentity(path);
        const label = path ?? resolveCodeViewCopy(language).title;
        const action = closeCommand(code, files, path);
        return {
          key,
          kind: 'code' as const,
          panelId: canvasWorkspaceTabs.code.panelId,
          tabId:
            key === active ? canvasWorkspaceTabs.code.tabId : 'file-' + encodeURIComponent(key),
          label,
          select: () => {
            code.onSelect();
            if (path) files?.select(path);
          },
          close: action ? { label: closeLabel + ': ' + label, action } : undefined,
        };
      })
    : [];
  return { active, tabs };
}
