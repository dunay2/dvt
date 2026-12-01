/** Present one SQL failure, its source range and copyable correlation details. */
import { useState } from 'react';
import type { ModelSqlDiagnostic } from '@dvt/contracts';
import type { ModelSqlFailure, ModelSqlFailureDetails } from '../../../ports/canvasModelSql';
import { Button } from '../../../components/ui/button';
import type { ModelSqlCopy } from './modelSqlCopy';
import styles from './CanvasModelSqlPanel.module.css';

type Props = Readonly<{
  failure: ModelSqlFailure | null;
  failureDetails: ModelSqlFailureDetails | null;
  problem: 'conflict' | 'applyFailed' | null;
  pending: string | null;
  hasContext: boolean;
  diagnostics: readonly ModelSqlDiagnostic[];
  sql: string;
  copy: ModelSqlCopy;
}>;

function diagnosticLocation(sql: string, offset: number | undefined, copy: ModelSqlCopy) {
  if (offset == null) return null;
  const lines = sql.slice(0, offset).split('\n');
  return copy.location
    .replace('{line}', String(lines.length))
    .replace('{column}', String(lines[lines.length - 1]!.length + 1));
}

function SqlFailureDetails({ text, copy }: Readonly<{ text: string; copy: ModelSqlCopy }>) {
  const [notice, setNotice] = useState('');
  const copyText = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setNotice(copy.copied);
    } catch {
      setNotice(copy.copyFailed);
    }
  };
  return (
    <details className={styles.failureDetails}>
      <summary>{copy.details}</summary>
      <Button size="sm" variant="ghost" onClick={() => void copyText()}>
        {copy.copyDetails}
      </Button>
      <span role="status">{notice}</span>
      <pre>{text}</pre>
    </details>
  );
}

function failureMessage(props: Props): string | null {
  const code = props.failureDetails?.code;
  if (code != null && Object.hasOwn(props.copy.failureReasons, code))
    return props.copy.failureReasons[code as keyof ModelSqlCopy['failureReasons']];
  return props.failure == null ? null : props.copy.failure[props.failure];
}

function diagnosticDetails(props: Props): string {
  const { diagnostics, sql, copy, failureDetails } = props;
  const diagnosticText = diagnostics
    .map((d) =>
      [d.code, diagnosticLocation(sql, d.startOffset, copy), d.message].filter(Boolean).join(' · ')
    )
    .join('\n');
  const details = [
    diagnosticText,
    failureDetails?.code,
    failureDetails?.status == null ? null : `HTTP ${failureDetails.status}`,
    failureDetails?.requestId,
    failureDetails?.sqlState == null ? null : `SQLSTATE ${failureDetails.sqlState}`,
  ]
    .filter(Boolean)
    .join('\n');
  return details;
}

function SqlDiagnosticList({
  diagnostics,
  sql,
  copy,
}: Pick<Props, 'diagnostics' | 'sql' | 'copy'>) {
  return (
    <ul aria-label={copy.diagnostics}>
      {diagnostics.map((diagnostic, index) => (
        <li key={`${diagnostic.code}:${index}`}>
          <strong>{copy.failureCode.replace('{code}', diagnostic.code)}</strong>
          <span>{diagnosticLocation(sql, diagnostic.startOffset, copy)}</span>
          <p>{diagnostic.message}</p>
        </li>
      ))}
    </ul>
  );
}

export function CanvasModelSqlMessages(props: Props): JSX.Element {
  const { failure, problem, pending, hasContext, diagnostics, copy } = props;
  const hasDiagnostics = diagnostics.length > 0;
  const details = diagnosticDetails(props);
  return (
    <>
      {failure != null || hasDiagnostics ? (
        <div role="alert" className={`${styles.message} ${styles.error}`}>
          {hasDiagnostics ? <SqlDiagnosticList {...props} /> : <p>{failureMessage(props)}</p>}
          <SqlFailureDetails key={details} text={details || failure!} copy={copy} />
        </div>
      ) : null}
      {problem == null ? null : (
        <p role="alert" className={`${styles.message} ${styles.error}`}>
          {copy[problem]}
        </p>
      )}
      <p className={styles.message} title={copy.unsupported}>
        {!hasContext && pending == null ? copy.contextRequired : copy.hint}
      </p>
    </>
  );
}
