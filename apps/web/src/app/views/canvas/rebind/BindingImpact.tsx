/** Compare the visible catalog with the saved schema. The command verifies the live target again. */
import type { SourceObjectColumn } from '@dvt/contracts';
import type { BindingCopy } from './sourceBindingCopy';

type Columns = readonly SourceObjectColumn[] | undefined;
function signature(column: SourceObjectColumn) {
  return JSON.stringify([
    column.type.trim().toLowerCase().replaceAll(/\s+/g, ' '),
    column.nullable,
  ]);
}
function columnIndex(columns: Columns) {
  const indexed = new Map(columns?.map((column) => [column.name, signature(column)]));
  return indexed.size > 0 && indexed.size === columns?.length ? indexed : undefined;
}

export function bindingImpact(current: Columns, target: Columns) {
  const before = columnIndex(current);
  const after = columnIndex(target);
  if (!before || !after) return { compatible: false } as const;
  const absent = [...before.keys()].filter((name) => !after.has(name));
  const added = [...after.keys()].filter((name) => !before.has(name));
  const changed = [...before.keys()].filter(
    (name) => after.has(name) && before.get(name) !== after.get(name)
  );
  return {
    compatible: absent.length + added.length + changed.length === 0,
    counts: `${before.size} → ${after.size}`,
    differences: { absent, added, changed },
  };
}

export function BindingImpact({
  impact,
  copy,
  consumers,
}: Readonly<{
  impact: ReturnType<typeof bindingImpact>;
  copy: BindingCopy;
  consumers: ReadonlySet<string>;
}>) {
  if (!impact.differences) return <p role="alert">{copy.incompatible}</p>;
  const labels = ['absent', 'added', 'changed'] as const;
  return (
    <section role="status" className="grid gap-1 text-xs wrap-anywhere max-h-40 overflow-auto">
      <strong>
        {copy.columns} · {impact.counts}
      </strong>
      {consumers.size > 0 && (
        <p>
          {copy.consumers} · {[...consumers].join(', ')}
        </p>
      )}
      {labels.map(
        (key) =>
          impact.differences[key].length > 0 && (
            <p key={key}>
              {copy[key]} · {impact.differences[key].join(', ')}
            </p>
          )
      )}
      {!impact.compatible && <p className="text-(--status-danger)">{copy.chooseCompatible}</p>}
    </section>
  );
}
