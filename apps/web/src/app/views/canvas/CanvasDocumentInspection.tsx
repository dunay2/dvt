/** Keep the author's Flow measured and inert while its read-only inspection is visible. */
import { useContext, type ReactNode } from 'react';
import { WorkbenchDocumentVisibility } from '../../components/workbench/WorkbenchDocumentVisibility';
import { DbtDependencyCanvas, type DependencyCanvasProps } from './DbtDependencyCanvas';

export function CanvasDocumentInspection({
  children,
  view,
}: Readonly<{
  children: ReactNode;
  view?: DependencyCanvasProps;
}>): JSX.Element {
  const showing = useContext(WorkbenchDocumentVisibility);
  return (
    <>
      <div
        className={`absolute inset-0 flex min-h-0 min-w-0 ${view ? 'invisible opacity-0 pointer-events-none' : ''}`}
        aria-hidden={!!view}
        {...(view ? { inert: '' } : {})}
      >
        <WorkbenchDocumentVisibility.Provider value={showing && !view}>
          {children}
        </WorkbenchDocumentVisibility.Provider>
      </div>
      {view && <DbtDependencyCanvas {...view} />}
    </>
  );
}
