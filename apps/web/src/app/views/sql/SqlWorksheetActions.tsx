/** Explicit file and conversion actions for the current editor. */
import { SqlWorksheetFiles } from '../code/SqlWorksheetFiles';
import { SqlWorksheetConversion } from './SqlWorksheetConversion';
import { SqlDraftSavedTime } from './SqlDraftSavedTime';
import type { SqlWorksheetConversionProps } from './sqlWorksheet.types';
import type { SqlWorksheetCopy } from './sqlWorksheetCopy';

type Props = Readonly<{
  conversion: SqlWorksheetConversionProps;
  onSqlChange: (sql: string) => void;
  copy: Pick<SqlWorksheetCopy, 'draftSaved'>;
  draftSavedAt: number | undefined;
  locale: string;
}>;

export function SqlWorksheetActions({
  conversion,
  onSqlChange,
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
    </>
  );
}
