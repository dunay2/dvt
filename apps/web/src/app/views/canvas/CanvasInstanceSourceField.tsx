/** Choose a table and map physical fields for just the inspected model instance. */
import { useState } from 'react';
import type { inspectPostgresInstanceSource } from '@dvt/postgres-projection';
import {
  sourceLabel,
  sourceMapping,
  sourceOption,
  sourceReview,
} from './canvasInstanceSourceOptions';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { InspectorPropertyField } from '../../components/inspector/InspectorPropertyField';
import type { CanonicalNode, CanonicalEdge } from '../../types/canonical';
import type { CanvasInspectorAuthoringContract } from './canvasInspectorAuthoring.types';
import { instanceSourceCopy } from './canvasInstanceSourceCopy';

type Props = Readonly<{
  node: CanonicalNode;
  nodes: readonly CanonicalNode[];
  edges: readonly CanonicalEdge[];
  authoring: CanvasInspectorAuthoringContract;
  dirty: boolean;
}>;
type Copy = (typeof instanceSourceCopy)[keyof typeof instanceSourceCopy];
type Binding = NonNullable<CanonicalNode['instanceSource']>;
type Review = ReturnType<typeof inspectPostgresInstanceSource>;
const style =
  'w-full min-w-0 rounded border border-(--border-default) bg-(--surface-panel) px-2 py-1 text-xs';

function FieldMapping({
  review,
  copy,
  binding,
  change,
}: Readonly<{
  review: Review;
  copy: Copy;
  binding: Binding;
  change: (value: Binding) => void;
}>) {
  if (review.problem === 'contract' || review.problem === 'connection')
    return <p role="alert">{copy[review.problem]}</p>;
  return (
    <details open={review.problem === 'fields'}>
      <summary className="cursor-pointer text-xs">
        {copy.mapping} · {review.fields.length}
      </summary>
      {review.fields.map((field) => (
        <label key={field.name} className="my-1 grid grid-cols-2 items-center gap-1 text-xs">
          <span className="truncate">{field.name}</span>
          <select
            className={style}
            value={review.columns.includes(field.physical) ? field.physical : ''}
            aria-label={field.name}
            aria-invalid={Boolean(field.problem)}
            onChange={(event) => change(sourceMapping(binding, field.name, event.target.value))}
          >
            <option value="">{copy.unassigned}</option>
            {review.columns.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
          {field.problem && (
            <span role="alert" className="col-span-2 text-amber-400">
              {field.name} · {copy[field.problem]}
            </span>
          )}
        </label>
      ))}
    </details>
  );
}

function SourceSelect({
  sources,
  binding,
  definition,
  copy,
  change,
}: Readonly<{
  sources: readonly CanonicalNode[];
  binding: Binding | undefined;
  definition: CanonicalNode;
  copy: Copy;
  change: (value: Binding | undefined) => void;
}>) {
  return (
    <InspectorPropertyField label={copy.label} action={null}>
      <select
        aria-label={copy.label}
        className={style}
        value={binding?.nodeId ?? ''}
        onChange={(event) =>
          change(event.target.value ? { nodeId: event.target.value } : undefined)
        }
      >
        <option value="">
          {copy.inherit} · {definition.name}
        </option>
        {sources.map((source) => (
          <option key={source.id} value={source.id}>
            {sourceLabel(source)}
          </option>
        ))}
      </select>
    </InspectorPropertyField>
  );
}

function useInstanceCommand(
  node: CanonicalNode,
  authoring: CanvasInspectorAuthoringContract,
  dirty: boolean
) {
  const lang = useApplicationLanguageStore((s) => s.language);
  const copy = instanceSourceCopy[lang.startsWith('es') ? 'es' : 'en'];
  const [failed, setFailed] = useState(false);
  const locked = dirty || !authoring.onSetInstanceSource;
  const change = (value: Binding | undefined) => {
    const result = authoring.onSetInstanceSource?.(node.id, value);
    setFailed(result?.outcome !== 'applied');
  };
  return { copy, failed, change, disabled: locked || !authoring.canEditNode };
}

function InstanceEditor({
  node,
  nodes,
  authoring,
  definition,
  dirty,
}: Props & Readonly<{ definition: CanonicalNode }>) {
  const { copy, change, failed, disabled } = useInstanceCommand(node, authoring, dirty);
  const binding = node.instanceSource;
  const sources = nodes.filter(sourceOption);
  const review = sourceReview(definition, sources, binding);
  return (
    <fieldset className="space-y-2 text-xs" disabled={disabled}>
      <SourceSelect
        sources={sources}
        definition={definition}
        copy={copy}
        binding={binding}
        change={change}
      />
      {dirty && <p role="status">{copy.dirty}</p>}
      {failed && <p role="alert">{copy.denied}</p>}
      {binding && review && (
        <FieldMapping binding={binding} review={review} copy={copy} change={change} />
      )}
    </fieldset>
  );
}

export function CanvasInstanceSourceField(props: Props) {
  const { node, nodes, edges } = props;
  if (node.kind !== 'dvt:transform' || !node.definitionId) return null;
  const definition = nodes.find((n) => n.id === node.definitionId);
  if (!definition) return null;
  const inputs = edges.filter((edge) => edge.targetId === definition.id);
  const ownEdges = edges.some((edge) => edge.targetId === node.id);
  const inherits = inputs.length === 1 && !ownEdges;
  if (!node.instanceSource && !inherits) return null;
  return <InstanceEditor key={node.id} {...props} definition={definition} />;
}
