/** Explicit file/conversion actions and history disclosure; never execute SQL. */
import { History } from 'lucide-react';
import { Button } from '../../components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '../../components/ui/tooltip';
import { SqlWorksheetFiles } from '../code/SqlWorksheetFiles';
import { SqlWorksheetConversion } from './SqlWorksheetConversion';
import { SqlDraftSavedTime } from './SqlDraftSavedTime';
import type { SqlWorksheetConversionProps } from './sqlWorksheet.types';
import type { SqlWorksheetCopy } from './sqlWorksheetCopy';
import styles from './SqlWorksheet.module.css';

type Props = Readonly<{
  conversion: SqlWorksheetConversionProps;
  onSqlChange: (sql: string) => void;
  historyOpen: boolean;
  onToggleHistory: () => void;
  copy: Pick<SqlWorksheetCopy, 'history' | 'historyTab' | 'draftSaved'>;
  draftSavedAt: number | undefined;
  locale: string;
}>;

export function SqlWorksheetActions({
  conversion,
  onSqlChange,
  historyOpen,
  onToggleHistory,
  copy,
  draftSavedAt,
  locale,
}: Props): JSX.Element {
  return (
    <>
      {draftSavedAt != null && (
        <SqlDraftSavedTime savedAt={draftSavedAt} label={copy.draftSaved} locale={locale} />
      )}
      <SqlWorksheetFiles scope={conversion.scope} sql={conversion.sql} onSqlChange={onSqlChange} />
      <SqlWorksheetConversion {...conversion} />
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            size="sm"
            variant="ghost"
            aria-label={copy.history}
            aria-pressed={historyOpen}
            onClick={onToggleHistory}
          >
            <History className={styles.icon} aria-hidden="true" />
            {copy.historyTab}
          </Button>
        </TooltipTrigger>
        <TooltipContent>{copy.history}</TooltipContent>
      </Tooltip>
    </>
  );
}
