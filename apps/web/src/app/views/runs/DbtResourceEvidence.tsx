/** Show authorized freshness or catalog evidence without accessing project files. */
import type { DbtObservations } from '@dvt/contracts';
import type { DbtEvidenceCopy } from './dbtStepEvidenceCopy';

type Resources = Pick<DbtObservations, 'sourceAge' | 'catalog'>;

export function DbtResourceEvidence({
  observations: { sourceAge, catalog },
  copy,
}: Readonly<{ observations: Resources; copy: DbtEvidenceCopy }>): JSX.Element | null {
  if (sourceAge)
    return (
      <dl
        data-slot="dbt-source-age"
        className="grid gap-2 break-all rounded border border-(--border-default) p-2 text-xs"
      >
        <div>
          <dt className="text-(--text-muted)">{copy.age}</dt>
          <dd className="font-mono">{Math.round(sourceAge.ageSeconds * 100) / 100} s</dd>
        </div>
        <div>
          <dt className="text-(--text-muted)">{copy.loaded}</dt>
          <dd>
            <time dateTime={sourceAge.loadedAt}>{sourceAge.loadedAt}</time>
          </dd>
        </div>
        <div>
          <dt className="text-(--text-muted)">{copy.checked}</dt>
          <dd>
            <time dateTime={sourceAge.checkedAt}>{sourceAge.checkedAt}</time>
          </dd>
        </div>
      </dl>
    );
  if (!catalog) return null;
  const omitted = catalog.columnCount - catalog.columns.length;
  return (
    <section
      data-slot="dbt-catalog"
      className="space-y-2 rounded border border-(--border-default) p-2 text-xs"
    >
      <h4 className="font-medium">{catalog.documented ? copy.documented : copy.undocumented}</h4>
      <p>
        {copy.coverage} · {catalog.documentedColumns} / {catalog.columnCount}
      </p>
      <dl
        aria-label={copy.columns}
        className="grid max-h-40 grid-cols-2 gap-1 overflow-y-auto break-all font-mono"
      >
        {catalog.columns.map((column) => (
          <div className="contents" key={column.name}>
            <dt>{column.name}</dt>
            <dd className="text-(--text-muted)">{column.type}</dd>
          </div>
        ))}
      </dl>
      {omitted > 0 && (
        <p>
          {copy.omitted} · {omitted}
        </p>
      )}
    </section>
  );
}
