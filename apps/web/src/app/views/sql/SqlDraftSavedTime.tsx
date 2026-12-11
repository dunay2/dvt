import styles from './SqlWorksheet.module.css';

export function SqlDraftSavedTime({
  savedAt,
  label,
  locale,
}: Readonly<{ savedAt: number; label: string; locale: string }>): JSX.Element {
  const date = new Date(savedAt);
  const time = new Intl.DateTimeFormat(locale, { timeStyle: 'short' }).format(date);
  return (
    <time className={styles.draftTime} data-slot="sql-draft-saved" dateTime={date.toISOString()}>
      {label.replace('{time}', () => time)}
    </time>
  );
}
