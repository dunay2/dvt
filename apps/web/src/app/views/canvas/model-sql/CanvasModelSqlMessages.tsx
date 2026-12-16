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
      <Button type="button" size="sm" variant="ghost" onClick={() => void copyText()}>
        {copy.copyDetails}
      </Button>
      <span role="status">{notice}</span>
      <pre>{text}</pre>
    </details>
  );
}

function failureMessage(props: Props): string | null {
  const input = props.failureDetails?.input;
  if (input != null)
    return props.copy.unavailableInput[input.cause].replace('{name}', () => input.name);
  const code = props.failureDetails?.code;
  if (code != null && Object.hasOwn(props.copy.failureReasons, code))
    return props.copy.failureReasons[code as keyof ModelSqlCopy['failureReasons']];
  return props.failure == null ? null : props.copy.failure[props.failure];
}

function requestDetails(details: ModelSqlFailureDetails | null) {
  if (details == null) return [];
  const { code, status, requestId, sqlState, input } = details;
  return [
    code,
    status == null ? null : `HTTP ${status}`,
    requestId,
    sqlState == null ? null : `SQLSTATE ${sqlState}`,
    ...Object.values(input ?? {}),
  ];
}

function diagnosticDetails({ diagnostics, sql, copy, failureDetails }: Props): string {
  const lines = diagnostics.map((d) =>
    [d.code, diagnosticLocation(sql, d.startOffset, copy), d.message].filter(Boolean).join(' · ')
  );
  return [...lines, ...requestDetails(failureDetails)].filter(Boolean).join('\n');
}

function diagnosticTitle(d: ModelSqlDiagnostic, copy: ModelSqlCopy) {
  if (d.code === 'unknown_column') return copy.unknownColumn;
  return d.code === 'unsupported_sql'
    ? copy.unsupportedTitle
    : copy.failureCode.replace('{code}', d.code);
}

function diagnosticAction(d: ModelSqlDiagnostic, sql: string, copy: ModelSqlCopy) {
  if (d.construct) return copy.constructs[d.construct];
  if (!d.orderBy && d.code !== 'unknown_column') return d.message;
  const token =
    d.startOffset != null && d.endOffset != null ? sql.slice(d.startOffset, d.endOffset) : '';
  if (!d.orderBy) return token;
  const alias = d.orderBy.alias;
  const hint = alias
    ? copy.orderAlias.replace('{alias}', () => '"' + alias.replaceAll('"', '""') + '"')
    : copy.orderField;
  return [token, hint].filter(Boolean).join(' · ');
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
          <strong>{diagnosticTitle(diagnostic, copy)}</strong>
          <span>{diagnosticLocation(sql, diagnostic.startOffset, copy)}</span>
          <p>{diagnosticAction(diagnostic, sql, copy)}</p>
        </li>
      ))}
    </ul>
  );
}

export function CanvasModelSqlMessages(props: Props): JSX.Element {
  const { failure, problem, pending, hasContext, diagnostics, copy } = props;
  const hasDiagnostics = diagnostics.length > 0;
  const needsInputs = !hasContext && pending == null && failure == null;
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
      {needsInputs ? <p className={styles.message}>{copy.contextRequired}</p> : null}
    </>
  );
}
