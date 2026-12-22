/** Trace a published column through the active Substrait analysis. */
import { useMemo, useState } from 'react';
import { LocateFixed } from 'lucide-react';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { useInspectorPresentation } from './canvasOperationInspectorPresentation';
import { useInspectModelInput } from './CanvasModelInspectorDock';
import { resolveModelOutputCopy } from './canvasModelOutputCopy';
import { modelOutputOrigins } from './canvasModelOutputOrigins';
import type { CanvasRelationalTreeNode } from './canvasRelationalTreeProjection';
import type { PresentedSlot } from './canvasWindowAlias';
import { useHighlightedOrigins } from './ModelLineageHighlight';
import styles from './CanvasModelOutputInspection.module.css';

type Result = ReturnType<typeof modelOutputOrigins>;
type Labels = ReturnType<typeof resolveModelOutputCopy>;

function OriginList({ result, copy }: Readonly<{ result: Result; copy: Labels }>) {
  const inspect = useInspectModelInput();
  return (
    <div aria-live="polite">
      {result.unresolved > 0 && <p className={styles.hint}>{copy.unresolved}</p>}
      {result.unresolved === 0 && !result.origins.length && (
        <p className={styles.hint}>{copy.independent}</p>
      )}
      <ul>
        {result.origins.map(({ source, relationId, ordinal, alias, column }, index) => {
          const label = ['#' + ordinal, source, alias, column].filter(Boolean).join(' · ');
          return (
            <li key={relationId + ':' + index}>
              <button
                type="button"
                className={styles.origin}
                disabled={!inspect}
                data-slot="model-lineage-follow"
                onClick={() => inspect?.(relationId)}
                aria-label={copy.follow + ' · ' + label}
              >
                <LocateFixed size={14} aria-hidden="true" />
                <span>{label}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function CanvasModelOutputLineage({
  root,
  fields,
  active,
}: Readonly<{
  root: CanvasRelationalTreeNode;
  fields: readonly PresentedSlot[];
  active: boolean;
}>) {
  const [id, setId] = useState('');
  const copy = resolveModelOutputCopy(useApplicationLanguageStore((s) => s.language));
  const selected = fields.find((field) => field.output?.fieldId === id);
  const dependencies = selected?.schema.sourceFieldIds;
  const result = useMemo(() => modelOutputOrigins(root, dependencies ?? []), [root, dependencies]);
  const [presentation] = useInspectorPresentation(root.relationId);
  useHighlightedOrigins(result.origins, active && presentation.tab !== 'sql');
  if (!fields.length) return null;
  return (
    <div className={styles.lineage} data-slot="model-output-lineage">
      <label className={styles.field}>
        {copy.lineage}
        <select
          value={selected ? id : ''}
          data-slot="model-lineage-field"
          onChange={(event) => setId(event.currentTarget.value)}
        >
          <option value="">{copy.choose}</option>
          {fields.map((field) => (
            <option key={field.key} value={field.output?.fieldId}>
              {field.outputAlias ?? field.name}
            </option>
          ))}
        </select>
      </label>
      {selected && <OriginList result={result} copy={copy} />}
    </div>
  );
}
