/** Convert the admitted operator defaults to an isolated set of editable values. */
import { SortField_SortDirection } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import type { DvtSubstraitSortDirection, DvtSubstraitSortKey } from '@dvt/postgres-projection';
import type { RankingName } from '../canvasMeasureFunctions';
import type { CanvasRelationalOperatorTool } from './OperatorTool';

export type OperatorFormValues = Readonly<{
  fieldId: string;
  direction: DvtSubstraitSortDirection;
  windowFunction: RankingName;
  aggregateFunction: 'count' | 'sum';
  measureFieldId: string;
  additionalGroupFieldIds: readonly string[];
  partitionFieldIds: readonly string[];
  alias: string;
  value: string;
  capabilityId: string;
  sortKeys: readonly DvtSubstraitSortKey[];
  offset: string;
  count: string;
}>;

function orderKeys(tool: CanvasRelationalOperatorTool): readonly DvtSubstraitSortKey[] {
  if (tool.sortKeys?.length) return tool.sortKeys;
  const first = tool.fields[0];
  return first
    ? [{ fieldId: first.fieldId, direction: SortField_SortDirection.ASC_NULLS_LAST }]
    : [];
}
function initialAlias(tool: CanvasRelationalOperatorTool) {
  if (tool.alias) return tool.alias;
  return tool.id === 'window' ? (tool.windowFunction ?? 'row_number') : 'total';
}

export function initialValues(tool: CanvasRelationalOperatorTool): OperatorFormValues {
  return {
    fieldId: tool.fieldId ?? tool.fields[0]?.fieldId ?? '',
    aggregateFunction: tool.aggregateFunction ?? 'count',
    measureFieldId: tool.measureFieldId ?? '',
    additionalGroupFieldIds: tool.additionalGroupFieldIds ?? [],
    partitionFieldIds: tool.partitionFieldIds ?? [],
    alias: initialAlias(tool),
    windowFunction: tool.windowFunction ?? 'row_number',
    direction: tool.direction ?? SortField_SortDirection.ASC_NULLS_LAST,
    value: tool.value ?? '',
    capabilityId: tool.capabilityId ?? tool.comparisons?.[0]?.capabilityId ?? '',
    sortKeys: orderKeys(tool),
    offset: tool.offset?.toString() ?? '',
    count: tool.count?.toString() ?? '',
  };
}

export function missingOperand(tool: CanvasRelationalOperatorTool, values: OperatorFormValues) {
  if (tool.id !== 'aggregate') return false;
  return values.aggregateFunction === 'sum' && !values.measureFieldId;
}
