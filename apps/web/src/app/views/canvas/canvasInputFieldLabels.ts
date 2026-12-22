/** Trace only direct aliases. Never guess which operand of a calculation to name. */
import { postgresOutputType } from '@dvt/postgres-projection';
import type { SelectedRelationInput } from './useSelectedRelationInput';
export function selectedInputFields(input: SelectedRelationInput) {
  const labels = inputFieldLabels(
    input.schema.bindings,
    input.analysis.document?.sidecar.fields ?? [],
    input.analysis.session.rootId
  );
  return input.schema.bindings
    .filter(
      (field) =>
        field.parentFieldId == null &&
        input.analysis.session.allowsInputSchema(input.schema.fields[field.outputOrdinal]!)
    )
    .map((field) => ({
      fieldId: field.fieldId,
      name: labels.get(field.fieldId) ?? field.displayName ?? field.fieldId,
      dataType: input.schema.fields[field.outputOrdinal]?.type.kind.case,
      typeLabel:
        postgresOutputType(input.schema.fields[field.outputOrdinal]!.type) ??
        input.schema.fields[field.outputOrdinal]?.type.kind.case,
      ordinal: field.outputOrdinal,
    }));
}

type NamedField = Readonly<{
  fieldId: string;
  relationId: string;
  sourceFieldId?: string;
  displayName?: string;
  outputOrdinal: number;
}>;

function outputNames(fields: readonly NamedField[], root: string) {
  const index = new Map(fields.map((field) => [field.fieldId, field]));
  const names = new Map<string, Set<string>>();
  for (const output of fields) {
    if (output.relationId !== root || !output.displayName) continue;
    const visited = new Set<string>();
    let id = output.sourceFieldId;
    while (id && !visited.has(id)) {
      visited.add(id);
      const set = names.get(id) ?? new Set<string>();
      set.add(output.displayName);
      names.set(id, set);
      id = index.get(id)?.sourceFieldId;
    }
  }
  return names;
}

export function inputFieldLabels(
  inputs: readonly NamedField[],
  fields: readonly NamedField[],
  root: string
) {
  const counts = new Map<string, number>();
  for (const { displayName } of inputs) {
    if (displayName) counts.set(displayName, (counts.get(displayName) ?? 0) + 1);
  }
  const duplicates = inputs.filter(
    (field) => field.displayName && counts.get(field.displayName)! > 1
  );
  const labels = new Map<string, string>();
  if (!duplicates.length) return labels;
  const aliases = outputNames(fields, root);
  for (const field of duplicates) {
    const names = aliases.get(field.fieldId);
    const name = names?.size === 1 ? [...names][0] : undefined;
    labels.set(field.fieldId, name ?? field.displayName + ' · ' + (field.outputOrdinal + 1));
  }
  return labels;
}
