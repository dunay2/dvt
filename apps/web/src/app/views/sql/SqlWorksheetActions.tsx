/** Explicit file and conversion actions for the current editor. */
import { SqlWorksheetConversion } from './SqlWorksheetConversion';
import { SqlDraftSavedTime } from './SqlDraftSavedTime';
import type { SqlWorksheetConversionProps } from './sqlWorksheet.types';
import type { SqlWorksheetCopy } from './sqlWorksheetCopy';

type Props = Readonly<{
  conversion: SqlWorksheetConversionProps;
  copy: Pick<SqlWorksheetCopy, 'draftSaved'>;
  draftSavedAt: number | undefined;
  locale: string;
}>;

export function SqlWorksheetActions({
  conversion,
  copy,
  draftSavedAt,
  locale,
}: Props): JSX.Element {
  return (
    <>
      {draftSavedAt != null && (
        <SqlDraftSavedTime savedAt={draftSavedAt} label={copy.draftSaved} locale={locale} />
      )}
      <SqlWorksheetConversion {...conversion} />
    </>
  );
}
