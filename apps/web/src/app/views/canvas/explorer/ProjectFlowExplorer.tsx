/** Present project Flow documents, including those closed in the current tab strip. */
import { useContext, useState } from 'react';
import { Workflow } from 'lucide-react';
import { FlowDocumentActions } from '../flowVersions/FlowDocumentActions';
import { RemoveFlowAction } from './ProjectFlowRemoval';
import { ProjectFlows } from '../useCanvasDocumentTabs';
import { CanvasExplorerSection } from './CanvasExplorerCatalog.templates';
import { normalizeCatalogueQuery } from './canvasExplorerSearch';
import styles from './CanvasExplorer.module.css';

export type FlowEntries = NonNullable<React.ContextType<typeof ProjectFlows>>['entries'];

export function useMatchingFlows(query: string, direct?: FlowEntries) {
  const entries = useContext(ProjectFlows)?.entries;
  const catalogue = entries?.length ? entries : direct;
  const search = normalizeCatalogueQuery(query);
  if (!catalogue?.length) return null;
  return catalogue.filter(({ title }) => normalizeCatalogueQuery(title).includes(search));
}

type Props = Readonly<{
  title: string;
  entries: ReturnType<typeof useMatchingFlows>;
}>;

export function ProjectFlowExplorer({ title, entries }: Props) {
  const [open, setOpen] = useState(true);
  if (!entries) return null;
  return (
    <CanvasExplorerSection
      title={title}
      count={entries.length}
      slot="project-flows"
      open={open}
      onOpenChange={setOpen}
    >
      <ul className={styles.list}>
        {entries.map((flow) => (
          <li key={flow.id} className={styles.itemRow} data-selected={flow.current}>
            <button
              type="button"
              className={styles.item}
              title={flow.title}
              data-slot="project-flow"
              data-flow-id={flow.id}
              aria-current={flow.current ? 'page' : undefined}
              disabled={flow.disabled}
              onClick={flow.open}
            >
              <Workflow size={15} aria-hidden="true" />
              <span className={styles.titleLine}>
                <span className={styles.name}>{flow.title}</span>
              </span>
            </button>
            <FlowDocumentActions flow={flow} />
            {flow.current && <RemoveFlowAction id={flow.id} />}
          </li>
        ))}
      </ul>
    </CanvasExplorerSection>
  );
}
