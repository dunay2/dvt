/** Connection/execution chrome and its catalogue recovery affordance. */
import type { ReactNode } from 'react';
import { Button } from '../../components/ui/button';
import { SqlWorksheetToolbar, type SqlWorksheetToolbarProps } from './SqlWorksheetToolbar';
import styles from './SqlWorksheet.module.css';

type Props = Readonly<{
  controls: Omit<SqlWorksheetToolbarProps, 'actions'>;
  actions?: ReactNode;
  connectionError: boolean;
  onRetryConnections: () => void;
}>;

export function SqlWorksheetHeader({
  controls,
  actions,
  connectionError,
  onRetryConnections,
}: Props): JSX.Element {
  const { copy } = controls;
  return (
    <>
      <SqlWorksheetToolbar {...controls} actions={actions} />
      <h1 className="sr-only">{copy.title}</h1>
      {connectionError ? (
        <p className={styles.error} role="alert">
          {copy.connectionsError}
          <Button className={styles.retry} variant="ghost" size="sm" onClick={onRetryConnections}>
            {copy.retry}
          </Button>
        </p>
      ) : null}
    </>
  );
}
