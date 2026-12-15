/** Read-only projection of an accepted entity revision. */
import type { EntityRevision, EntitySource } from '@dvt/contracts';
import { KeyRound } from 'lucide-react';

import type { EntityCopy } from './entityCopy';
import { boundSource } from './entityDraft';
import styles from './EntitiesView.module.css';

export function EntityDetails({
  record,
  sources,
  copy,
}: Readonly<{ record: EntityRevision; sources: EntitySource[]; copy: EntityCopy }>): JSX.Element {
  const { definition } = record;
  const names = new Map(definition.attributes.map((item) => [item.id, item.name]));
  return (
    <>
      <p>{definition.description}</p>
      <dl className={styles.facts}>
        <dt>{copy.grain}</dt>
        <dd>{definition.grain}</dd>
        {definition.source && (
          <>
            <dt>{copy.source}</dt>
            <dd>{boundSource(definition, sources)?.name ?? copy.missing}</dd>
          </>
        )}
        <dt>{copy.key}</dt>
        <dd>{definition.key.map((id) => names.get(id)).join(' + ')}</dd>
        <dt>{copy.owner}</dt>
        <dd>{record.owner}</dd>
        <dt>{copy.author}</dt>
        <dd>
          {record.author} · {copy.revision} {record.revision}
        </dd>
      </dl>
      <table>
        <thead>
          <tr>
            <th>{copy.attribute}</th>
            <th>{copy.key}</th>
            {definition.source && <th>{copy.column}</th>}
          </tr>
        </thead>
        <tbody>
          {definition.attributes.map((item) => (
            <tr key={item.id}>
              <td>{item.name}</td>
              <td>
                {definition.key.includes(item.id) && <KeyRound size={15} aria-label={copy.key} />}
              </td>
              {definition.source && <td>{item.column}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
