/** The persistent shell hosts the admitted editors' tab controls. */
import { createContext, useState, useContext, type ReactNode } from 'react';
import styles from './WorkbenchDocuments.module.css';

export const WorkbenchHeader = createContext<HTMLDivElement | null>(null);
const HeaderRef = createContext<((node: HTMLDivElement | null) => void) | null>(null);

export function WorkbenchHeaderProvider({
  children,
}: Readonly<{ children: ReactNode }>): JSX.Element {
  const [header, setHeader] = useState<HTMLDivElement | null>(null);
  return (
    <HeaderRef.Provider value={setHeader}>
      <WorkbenchHeader.Provider value={header}>{children}</WorkbenchHeader.Provider>
    </HeaderRef.Provider>
  );
}

export function WorkbenchHeaderSlot({
  hidden,
  children,
}: Readonly<{ hidden: boolean; children: ReactNode }>): JSX.Element {
  const ref = useContext(HeaderRef);
  if (!ref) return <>{children}</>;
  return (
    <div ref={ref} data-slot="workbench-document-strip" hidden={hidden} className={styles.strip} />
  );
}
