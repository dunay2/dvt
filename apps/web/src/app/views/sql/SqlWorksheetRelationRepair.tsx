/** Use the same explicit correction controls in Canvas and standalone SQL. */
import { Button } from '../../components/ui/button';
import type { SqlWorksheetCopy } from './sqlWorksheetCopy';
import type { SqlRelationRepair } from './sqlWorksheetRelationRecovery';
import styles from './SqlWorksheetSelectHelp.module.css';

export function SqlWorksheetRelationRepair({
  options,
  applyRepair,
  copy,
}: Readonly<{
  options: readonly SqlRelationRepair[];
  applyRepair: (repair: SqlRelationRepair) => void;
  copy: SqlWorksheetCopy;
}>): JSX.Element | null {
  if (options.length === 0) return null;
  return (
    <ul className={styles.projections}>
      {options.map((option) => (
        <li key={option.insertion.fragment}>
          <Button
            type="button"
            variant="outline"
            className={styles.projection}
            onClick={() => applyRepair(option)}
          >
            <code>
              {copy.useQualifiedSource.replace('{relation}', () => option.insertion.fragment)}
            </code>
          </Button>
        </li>
      ))}
    </ul>
  );
}
