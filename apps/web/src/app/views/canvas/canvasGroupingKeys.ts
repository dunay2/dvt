/** Resolve grouping slots in expression order without changing downstream field positions. */
import { SubstraitAnalysisError, type RelationAnalysisResult } from '@dvt/substrait-analysis';
import { DvtSemanticFieldNameV1Schema } from '@dvt/contracts';

export type GroupingRequest = Readonly<{
  fieldId: string;
  additionalGroupFieldIds?: readonly string[];
  alias: string;
}>;

export function resolveGroupingKeys(schema: RelationAnalysisResult, request: GroupingRequest) {
  const alias = DvtSemanticFieldNameV1Schema.parse(request.alias.trim());
  const ids = [request.fieldId, ...(request.additionalGroupFieldIds ?? [])];
  if (new Set(ids).size !== ids.length)
    throw new SubstraitAnalysisError('invalid_binding', 'Grouping keys must be distinct.');
  const inputs = new Map(
    schema.bindings.filter((f) => f.parentFieldId == null).map((f) => [f.fieldId, f])
  );
  const ordinals = ids.map((id) => {
    const field = inputs.get(id);
    if (!field || field.displayName === alias)
      throw new SubstraitAnalysisError(
        'invalid_binding',
        'Grouping needs an input field and a distinct measure name.'
      );
    return field.outputOrdinal;
  });
  return { alias, ordinals };
}
