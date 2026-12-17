/** Explain LOCAL workflows and open only generations already listed in the active workspace. */
import type { LocalDataGenerationManifestV1 } from '@dvt/contracts';
import { ArrowRight, ListFilter, Rows3, Table2 } from 'lucide-react';

import { Button } from '../../components/ui/button';
import { relationLabel } from './localDataChoice';
import type { LocalDataCopy } from './localDataCopy';
import styles from './LocalDataView.module.css';

type Generation = LocalDataGenerationManifestV1;

export function LocalDataExamples({
  copy,
  heads,
  busy,
  onOpen,
}: Readonly<{
  copy: LocalDataCopy;
  heads: readonly Generation[];
  busy: boolean;
  onOpen: (head: Generation) => void;
}>): JSX.Element {
  const examples = [
    {
      icon: Rows3,
      title: copy.sampleTitle,
      help: copy.sampleHelp,
      head: heads.find((item) => item.coverage.kind === 'sample'),
    },
    {
      icon: Table2,
      title: copy.fullTitle,
      help: copy.fullHelp,
      head: heads.find((item) => item.coverage.kind === 'full'),
    },
    { icon: ListFilter, title: copy.filterTitle, help: copy.filterHelp },
  ];
  return (
    <section className={styles.examples} aria-label={copy.examples}>
      <h2>{copy.examples}</h2>
      <ul>
        {examples.map(({ icon: Icon, title, help, head }) => (
          <li key={title}>
            <Icon aria-hidden="true" />
            <div>
              <h3>{title}</h3>
              <p>{help}</p>
              {head && (
                <Button
                  type="button"
                  className={styles.exampleLink}
                  variant="ghost"
                  size="sm"
                  disabled={busy}
                  onClick={() => onOpen(head)}
                >
                  <span>
                    <bdi>{relationLabel(head.request.sourceRef.sourceObjectId)}</bdi>
                    <small>
                      {head.request.sourceRef.connectionRef.connectionId} ·{' '}
                      {copy.rows(head.rowCount)}
                    </small>
                  </span>
                  {copy.open}
                  <ArrowRight aria-hidden="true" />
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
