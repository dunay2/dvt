/** Disposable properties presented by an admitted operation form. */
import type { RankingName } from '../canvasMeasureFunctions';
import type { DvtSubstraitSortKey, DvtSubstraitSortDirection } from '@dvt/postgres-projection';
import type { resolveDvtSubstraitFilterCapabilities } from '../canvasFilterCapabilities';

type FormField = Readonly<{ fieldId: string; name: string; dataType?: string; typeLabel?: string }>;
export type CanvasRelationalOperatorTool = Readonly<{
  id: 'filter' | 'aggregate' | 'window' | 'sort' | 'fetch';
  enabled: boolean;
  restriction?:
    | 'filterPredicate'
    | 'noComparableField'
    | 'groupingKeys'
    | 'groupingMeasure'
    | 'windowShape'
    | 'windowOrder'
    | 'windowPartitions';
  active: boolean;
  fields: readonly FormField[];
  additionalGroupFieldIds?: readonly string[];
  alias?: string;
  fieldId?: string;
  aggregateFunction?: 'count' | 'sum';
  measureFieldId?: string;
  measureFields?: readonly FormField[];
  excludedMeasureFields?: readonly FormField[];
  windowFunctions?: readonly RankingName[];
  windowFunction?: RankingName;
  windowFieldId?: string;
  direction?: DvtSubstraitSortDirection;
  partitionFieldIds?: readonly string[];
  value?: string;
  capabilityId?: string;
  comparisons?: ReturnType<typeof resolveDvtSubstraitFilterCapabilities>;
  sortKeys?: readonly DvtSubstraitSortKey[];
  offset?: bigint | null;
  count?: bigint | null;
}>;
