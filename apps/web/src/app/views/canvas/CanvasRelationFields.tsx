/** Compact derived schema for the selected instance; inspecting it never runs a provider query. */
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { sourceOccurrenceCopy } from './relational-source-occurrence/sourceOccurrenceCopy';
import { useCanvasRelationFields } from './useCanvasRelationFields';
import { resolveCanvasViewCopy } from './canvasCopyCatalog';
import { CanvasRelationFieldsTemplate } from './CanvasRelationFields.templates';
import { formatCanvasOutputType } from './canvasOutputTypeLabel';

export function CanvasRelationFields({
  relationId,
}: Readonly<{ relationId: string }>): JSX.Element | null {
  const language = useApplicationLanguageStore((state) => state.language);
  const copy = sourceOccurrenceCopy(language);
  const viewCopy = resolveCanvasViewCopy(language);
  const model = useCanvasRelationFields(relationId);
  if (!model.available) return null;
  const result = model.result;
  return (
    <CanvasRelationFieldsTemplate
      label={viewCopy.relationalTreeOutputLabel}
      loading={model.loading}
      error={model.error == null ? null : copy.fieldsUnavailable}
      fields={
        result?.bindings
          .filter((field) => field.parentFieldId == null)
          .sort((left, right) => left.outputOrdinal - right.outputOrdinal)
          .map((field) => ({
            id: field.fieldId,
            name: field.displayName ?? '',
            type: formatCanvasOutputType(
              result.fields[field.outputOrdinal]?.type,
              viewCopy.inspectorOutputAllowsNullLabel
            ),
          })) ?? []
      }
    />
  );
}
