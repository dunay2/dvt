/** Translate form values into the existing selected-relation commands. */
import type { SubstraitDocument } from '@dvt/substrait-analysis';
import type { OperatorFormValues } from './operatorFormValues';
import type { CanvasRelationAnalysisSession } from '../canvasRelationAnalysisSession';
import type { SelectedUnaryRequest } from '../canvasSelectedRelationUnary';
import { applySelectedRelationFilter } from '../canvasSelectedRelationFilter';
import { applySelectedRelationSortFetch } from '../canvasSelectedRelationSortFetch';
import { applySelectedRelationAggregate } from '../canvasSelectedRelationAggregate';
import { applySelectedRelationWindow } from '../canvasSelectedRelationWindow';

type UnaryFormRequest = SelectedUnaryRequest &
  Pick<
    OperatorFormValues,
    'fieldId' | 'value' | 'alias' | 'capabilityId' | 'sortKeys' | 'offset' | 'count'
  > &
  Partial<
    Pick<
      OperatorFormValues,
      | 'aggregateFunction'
      | 'measureFieldId'
      | 'additionalGroupFieldIds'
      | 'windowFunction'
      | 'direction'
      | 'partitionFieldIds'
    >
  > &
  Readonly<{ tool: 'filter' | 'sort' | 'fetch' | 'aggregate' | 'window' }>;

const apply: Record<
  UnaryFormRequest['tool'],
  (session: CanvasRelationAnalysisSession, request: UnaryFormRequest) => Promise<SubstraitDocument>
> = {
  aggregate: applySelectedRelationAggregate,
  window: applySelectedRelationWindow,
  filter: (session, request) => applySelectedRelationFilter(session, request),
  sort: (session, request) =>
    applySelectedRelationSortFetch(session, {
      ...request,
      operation: 'sort',
      keys: request.sortKeys,
    }),
  fetch: (session, request) =>
    applySelectedRelationSortFetch(session, {
      ...request,
      operation: 'fetch',
      offset: request.offset.trim() === '' ? undefined : BigInt(request.offset),
      count: request.count.trim() === '' ? undefined : BigInt(request.count),
    }),
};

export async function applySelectedUnaryTool(
  session: CanvasRelationAnalysisSession,
  request: UnaryFormRequest
): Promise<SubstraitDocument> {
  return apply[request.tool](session, request);
}
