/** Select a projection for one relation without executing the edited SQL. */
import { useId, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import type { WorkspaceScope } from '../../ports/sessionContext';
import { useSessionContext, useWarehouseSourceImportPort } from '../../services/AppServicesContext';
import type { SqlWorksheetCopy } from './sqlWorksheetCopy';
import type { SqlWorksheetConnection } from './sqlWorksheet.types';
import {
  createSqlWorksheetCatalogueReader,
  projectSqlWorksheetCataloguePages,
  sqlWorksheetObjectOptions,
} from './sqlWorksheetCatalogueQueries';
import {
  filterSqlWorksheetProjections,
  sqlWorksheetRelationColumns,
  type SqlWorksheetRelation,
} from './sqlWorksheetSelect';
import styles from './SqlWorksheetSelectHelp.module.css';

type Props = Readonly<{
  scope: WorkspaceScope;
  scopeKey: string;
  connection: SqlWorksheetConnection;
  relation: SqlWorksheetRelation;
  rejected: boolean;
  copy: SqlWorksheetCopy;
  onChoose: (sql: string) => void;
}>;

function useRelationColumns({ scope, scopeKey, relation, connection }: Props) {
  const session = useSessionContext();
  const port = useWarehouseSourceImportPort();
  const connectionId = connection.id;
  const read = createSqlWorksheetCatalogueReader({ scope, session, port, connectionId });
  const query = useInfiniteQuery(
    sqlWorksheetObjectOptions(
      { scopeKey, connectionId, open: relation.schema !== null, read },
      { connectionId, schema: null, query: relation.name }
    )
  );
  const { objects } = projectSqlWorksheetCataloguePages(query.data);
  return sqlWorksheetRelationColumns(relation, connection.database, objects);
}

function SqlWorksheetSelectOptions({ id, ...props }: Props & Readonly<{ id: string }>) {
  const { relation, copy, onChoose } = props;
  const [filter, setFilter] = useState('');
  const columns = useRelationColumns(props);
  const projections = filterSqlWorksheetProjections(columns, filter);
  const buildQuery = (projection: string) => `SELECT ${projection} FROM ${relation.sql};`;
  return (
    <div id={id} className={styles.options}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const [only] = projections;
          if (projections.length === 1 && only !== undefined) onChoose(buildQuery(only));
        }}
      >
        <Input
          className={styles.filter}
          value={filter}
          aria-label={copy.filterSelect}
          placeholder={copy.filterSelect}
          onChange={(event) => setFilter(event.currentTarget.value)}
        />
      </form>
      {projections.length === 0 ? <p role="status">{copy.noSelectMatches}</p> : null}
      <ul className={styles.projections}>
        {projections.map((projection) => (
          <li key={projection}>
            <Button
              variant="ghost"
              size="sm"
              className={styles.projection}
              title={buildQuery(projection)}
              onClick={() => onChoose(buildQuery(projection))}
            >
              <code>SELECT {projection}</code>
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function SqlWorksheetSelectHelp(props: Props): JSX.Element {
  const { copy, rejected } = props;
  const id = useId();
  const [open, setOpen] = useState(false);
  const Icon = open ? ChevronUp : ChevronDown;
  return (
    <section
      className={styles.assistant}
      data-slot="sql-worksheet-select-help"
      data-rejected={rejected}
    >
      <div className={styles.summary}>
        {rejected ? <p role="alert">{copy.relationNeedsSelect}</p> : null}
        <Button
          className={styles.action}
          variant="ghost"
          size="sm"
          aria-expanded={open}
          aria-controls={open ? id : undefined}
          onClick={() => setOpen(!open)}
        >
          {copy.completeSelect}
          <Icon aria-hidden="true" />
        </Button>
      </div>
      {open ? <SqlWorksheetSelectOptions id={id} {...props} /> : null}
    </section>
  );
}
