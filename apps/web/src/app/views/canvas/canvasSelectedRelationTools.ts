import { dvtSubstraitExpression } from './canvasDvtSubstraitExpression';
/** Project unary controls from typed Substrait input facts, never from a SQL profile reader. */
import { DVT_SUBSTRAIT_CAPABILITY_CATALOG_V1 } from '@dvt/contracts';
import { postgresOutputType, type DvtSubstraitSortDirection } from '@dvt/postgres-projection';
import type { SelectedRelationInput } from './useSelectedRelationInput';
import type { CanvasRelationalOperatorTool } from './relational-operator-form/OperatorTool';
import {
  canFilterField,
  inspectFilterPredicate,
  resolveDvtSubstraitFilterCapabilities,
} from './canvasFilterCapabilities';
import { fetchValue } from './canvasUnaryLiteral';
import { selectedSortDirections } from './canvasSelectedRelationSortFetch';
import {
  selectedInputFields as inputFields,
  aggregateTool,
  windowTool,
} from './canvasSelectedMeasureTools';

type Fields = ReturnType<typeof inputFields>;
function fieldAt(fields: Fields, ordinal: number | null | undefined) {
  return fields.find((field) => field.ordinal === ordinal);
}
function textFirst(a: Fields[number], b: Fields[number]) {
  return Number(b.dataType === 'string') - Number(a.dataType === 'string');
}
function filterFields(input: SelectedRelationInput) {
  return inputFields(input)
    .filter((field) => canFilterField(input.schema.fields[field.ordinal]?.type))
    .sort(textFirst)
    .map((field) => ({
      ...field,
      typeLabel: postgresOutputType(input.schema.fields[field.ordinal]!.type) ?? field.dataType,
    }));
}
function editedPredicate(input: SelectedRelationInput) {
  const filter = input.target.relation.relType;
  if (input.intent !== 'edit' || filter.case !== 'filter') return null;
  return inspectFilterPredicate(input.target.plan, filter.value.condition, input.schema.fields);
}
function filterDefaults(fields: Fields, predicate: ReturnType<typeof editedPredicate>) {
  if (!predicate) return {};
  const { sourceOrdinal, capabilityId, value } = predicate;
  return { fieldId: fieldAt(fields, sourceOrdinal)?.fieldId, capabilityId, value };
}

function filterRestriction(
  input: SelectedRelationInput,
  fields: Fields,
  fieldId?: string
): CanvasRelationalOperatorTool['restriction'] {
  if (!fields.length) return 'noComparableField';
  if (input.intent === 'edit' && !fieldId) return 'filterPredicate';
}

function filterTool(input: SelectedRelationInput): CanvasRelationalOperatorTool {
  const fields = filterFields(input);
  const predicate = editedPredicate(input);
  const defaults = filterDefaults(fields, predicate);
  const comparisons = resolveDvtSubstraitFilterCapabilities({
    dataType: fields[0]?.dataType ?? '',
  });
  const restriction = filterRestriction(input, fields, defaults.fieldId);
  return {
    id: 'filter',
    active: input.intent === 'edit',
    fields,
    comparisons,
    restriction,
    enabled: restriction == null && comparisons.length > 0,
    ...defaults,
  };
}

function sortFields(input: SelectedRelationInput, fields: ReturnType<typeof inputFields>) {
  const sort = input.target.relation.relType;
  if (input.intent !== 'edit' || sort.case !== 'sort') return [];
  return sort.value.sorts.map((key) => {
    if (key.sortKind.case !== 'direction' || !selectedSortDirections.has(key.sortKind.value))
      return null;
    const ordinal = dvtSubstraitExpression.fieldOrdinal(key.expr);
    const field = fieldAt(fields, ordinal);
    return field
      ? { fieldId: field.fieldId, direction: key.sortKind.value as DvtSubstraitSortDirection }
      : null;
  });
}
function sortTool(input: SelectedRelationInput): CanvasRelationalOperatorTool {
  const fields = inputFields(input);
  const keys = sortFields(input, fields);
  const sortKeys = keys.filter((key) => key != null);
  const complete = keys.length > 0 && keys.length === sortKeys.length;
  return {
    id: 'sort',
    active: input.intent === 'edit',
    fields,
    enabled: fields.length > 0 && (input.intent === 'insert' || complete),
    sortKeys,
  };
}

function fetchBounds(input: SelectedRelationInput) {
  const fetch = input.target.relation.relType;
  if (input.intent !== 'edit' || fetch.case !== 'fetch') return { offset: null, count: null };
  return { offset: fetchValue(fetch.value.offsetExpr), count: fetchValue(fetch.value.countExpr) };
}
function fetchTool(input: SelectedRelationInput): CanvasRelationalOperatorTool {
  const { offset, count } = fetchBounds(input);
  return {
    id: 'fetch',
    active: input.intent === 'edit',
    fields: inputFields(input),
    enabled: offset !== undefined && count !== undefined,
    offset,
    count,
  };
}

export const selectedUnaryTools = {
  filter: filterTool,
  aggregate: aggregateTool,
  window: windowTool,
  sort: sortTool,
  fetch: fetchTool,
};
export const selectedUnaryToolIds = Object.keys(
  selectedUnaryTools
) as (keyof typeof selectedUnaryTools)[];

function operationAdmitted(operation: keyof typeof selectedUnaryTools) {
  const message = {
    filter: 'FilterRel',
    sort: 'SortRel',
    fetch: 'FetchRel',
    aggregate: 'AggregateRel',
    window: 'ProjectRel',
  }[operation];
  return DVT_SUBSTRAIT_CAPABILITY_CATALOG_V1.entries.some(
    (entry) =>
      entry.profileStatus === 'supported-profile' && entry.entryId.endsWith(`/substrait.${message}`)
  );
}
export function projectSelectedRelationTool(
  input: SelectedRelationInput | null,
  operation: keyof typeof selectedUnaryTools
): CanvasRelationalOperatorTool | null {
  if (
    input == null ||
    (input.intent === 'edit' &&
      input.target.relation.relType.case !== (operation === 'window' ? 'project' : operation))
  )
    return null;
  const tool = selectedUnaryTools[operation](input);
  return { ...tool, enabled: tool.enabled && operationAdmitted(operation) };
}
