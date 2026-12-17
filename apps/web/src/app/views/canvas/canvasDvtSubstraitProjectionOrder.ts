/** Change the order of emitted FieldIds, mappings and root names together. */
import { inspectDvtSubstraitProjectionDraft } from './canvasDvtSubstraitProjectionInspection';
import type {
  DvtSubstraitProjectionDraft,
  DvtSubstraitProjectionOutput,
} from './canvasDvtSubstraitProjectionModel';
import { cloneProjectionRoot } from './canvasDvtSubstraitProjectionStructure';

type ReorderRequest = Readonly<{
  fieldId: string;
  targetFieldId: string;
  placement: 'before' | 'after';
}>;

function reorderedFields(
  outputs: readonly DvtSubstraitProjectionOutput[],
  args: ReorderRequest
): DvtSubstraitProjectionOutput[] | null {
  const selected = outputs.find((field) => field.fieldId === args.fieldId);
  if (selected == null || args.fieldId === args.targetFieldId) return null;
  const ordered = outputs.filter((field) => field !== selected);
  const position = ordered.findIndex((field) => field.fieldId === args.targetFieldId);
  if (position < 0) return null;
  ordered.splice(args.placement === 'after' ? position + 1 : position, 0, selected);
  return ordered;
}

export function reorderDvtSubstraitProjectionOutputs(
  draft: DvtSubstraitProjectionDraft,
  args: ReorderRequest
): DvtSubstraitProjectionDraft {
  const inspection = inspectDvtSubstraitProjectionDraft(draft);
  if (!inspection.ok) return draft;
  const ordered = reorderedFields(inspection.projection.outputs, args);
  const edit = cloneProjectionRoot(draft.plan);
  if (ordered == null || edit == null) return draft;
  const mapping = ordered.map(({ outputOrdinal }) => edit.mapping[outputOrdinal]!);
  edit.mapping.splice(0, edit.mapping.length, ...mapping);
  edit.root.names = ordered.map(({ name }) => name);
  const ordinalById = new Map(ordered.map(({ fieldId }, ordinal) => [fieldId, ordinal]));
  return {
    plan: edit.plan,
    sidecar: {
      ...draft.sidecar,
      fields: draft.sidecar.fields.map((field) => {
        const outputOrdinal = ordinalById.get(field.fieldId);
        return outputOrdinal == null ? field : { ...field, outputOrdinal };
      }),
    },
  };
}
