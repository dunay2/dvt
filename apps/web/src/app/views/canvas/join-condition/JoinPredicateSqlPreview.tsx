/** Render the current compiled ON expression through the PostgreSQL projection. */
import { useEffect, useState } from 'react';
import { renderPostgresJoinPredicate } from '@dvt/postgres-projection';
import type { CanvasSemanticEditorCopy } from '../canvasSemanticEditorCopy';
import type { compileJoinFormulaInScope } from '../canvasJoinPredicateFormula';

type Props = Readonly<{
  compiled: ReturnType<typeof compileJoinFormulaInScope>;
  inputs: Parameters<typeof renderPostgresJoinPredicate>[2];
  copy: CanvasSemanticEditorCopy['joinFormula'];
}>;

export function JoinPredicateSqlPreview({ compiled, inputs, copy }: Props) {
  const [preview, setPreview] = useState<{
    compiled: Props['compiled'];
    inputs: Props['inputs'];
    sql: string | null;
  }>();
  const current = preview?.compiled === compiled && preview.inputs === inputs ? preview : undefined;
  useEffect(() => {
    let active = true;
    const show = (sql: string | null) => {
      if (active) setPreview({ compiled, inputs, sql });
    };
    void Promise.resolve()
      .then(() => renderPostgresJoinPredicate(compiled.plan, compiled.expression, inputs))
      .then(show, () => show(null));
    return () => {
      active = false;
    };
  }, [compiled, inputs]);
  return (
    <section className="formula-sql-preview" aria-label={copy.previewSql}>
      <h4>{copy.previewSql}</h4>
      {current?.sql ? (
        <pre data-slot="join-predicate-sql-preview">
          <code>{current.sql}</code>
        </pre>
      ) : (
        <p role="status">{current == null ? copy.projectingSql : copy.sqlUnavailable}</p>
      )}
      {compiled.mayRejectValue ? <p role="status">{copy.castValueWarning}</p> : null}
    </section>
  );
}
