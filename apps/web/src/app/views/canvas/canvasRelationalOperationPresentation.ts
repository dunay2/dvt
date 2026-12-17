/** Owned concern: shared presentation metadata; never admission, execution or semantic authority. */
import {
  AlertTriangle,
  ArrowDownUp,
  ChartNoAxesCombined,
  Columns3,
  Filter,
  FunctionSquare,
  Layers3,
  Link2,
  ListFilter,
  Sigma,
  Table2,
} from 'lucide-react';
import { CanvasRelationalJoinIcon } from './CanvasRelationalJoinIcon';
import type { CanvasViewCopy } from './canvasCopy.types';
import type {
  CanvasRelationalOperation,
  CanvasRelationalOperationChoice,
} from './canvasRelationalOperationChoices';

export type CanvasRelationalOperationPresentation = Readonly<{
  labelKey: keyof CanvasViewCopy;
  icon: typeof Table2 | typeof CanvasRelationalJoinIcon;
  category:
    | 'read'
    | 'project'
    | 'join'
    | 'cross'
    | 'set'
    | 'filter'
    | 'aggregate'
    | 'window'
    | 'sort'
    | 'fetch'
    | 'unsupported';
}>;

export const canvasRelationalOperationPresentation = {
  projection: {
    labelKey: 'relationalTreeProjectOperationLabel',
    icon: Columns3,
    category: 'project',
  },
  inner_join: {
    labelKey: 'inspectorDvtSubstraitInnerJoinAction',
    icon: CanvasRelationalJoinIcon,
    category: 'join',
  },
  left_join: {
    labelKey: 'inspectorDvtSubstraitLeftJoinAction',
    icon: CanvasRelationalJoinIcon,
    category: 'join',
  },
  right_join: {
    labelKey: 'inspectorDvtSubstraitRightJoinAction',
    icon: CanvasRelationalJoinIcon,
    category: 'join',
  },
  full_outer_join: {
    labelKey: 'inspectorDvtSubstraitFullOuterJoinAction',
    icon: CanvasRelationalJoinIcon,
    category: 'join',
  },
  left_semi_join: {
    labelKey: 'inspectorDvtSubstraitLeftSemiJoinAction',
    icon: CanvasRelationalJoinIcon,
    category: 'join',
  },
  left_anti_join: {
    labelKey: 'inspectorDvtSubstraitLeftAntiJoinAction',
    icon: CanvasRelationalJoinIcon,
    category: 'join',
  },
  right_semi_join: {
    labelKey: 'inspectorDvtSubstraitRightSemiJoinAction',
    icon: CanvasRelationalJoinIcon,
    category: 'join',
  },
  right_anti_join: {
    labelKey: 'inspectorDvtSubstraitRightAntiJoinAction',
    icon: CanvasRelationalJoinIcon,
    category: 'join',
  },
  cross_join: {
    labelKey: 'inspectorDvtSubstraitCrossJoinAction',
    icon: CanvasRelationalJoinIcon,
    category: 'cross',
  },
  union_all: { labelKey: 'inspectorDvtSubstraitUnionAllAction', icon: Layers3, category: 'set' },
  union_distinct: {
    labelKey: 'inspectorDvtSubstraitUnionDistinctAction',
    icon: Layers3,
    category: 'set',
  },
  intersect_distinct: {
    labelKey: 'inspectorDvtSubstraitIntersectDistinctAction',
    icon: Layers3,
    category: 'set',
  },
  except_distinct: {
    labelKey: 'inspectorDvtSubstraitExceptDistinctAction',
    icon: Layers3,
    category: 'set',
  },
  intersect_all: {
    labelKey: 'inspectorDvtSubstraitIntersectAllAction',
    icon: Layers3,
    category: 'set',
  },
  except_all: { labelKey: 'inspectorDvtSubstraitExceptAllAction', icon: Layers3, category: 'set' },
} as const satisfies Record<CanvasRelationalOperation, CanvasRelationalOperationPresentation>;

export type CanvasPresentationOperation =
  | CanvasRelationalOperation
  | 'reference'
  | 'read'
  | 'filter'
  | 'aggregate'
  | 'field_transform'
  | 'window'
  | 'sort'
  | 'fetch'
  | 'unsupported';

export const canvasRelationalUnaryPresentation = {
  reference: { labelKey: 'operationReferenceLabel', icon: Link2, category: 'read' },
  read: { labelKey: 'operationReadLabel', icon: Table2, category: 'read' },
  filter: { labelKey: 'operationFilterLabel', icon: Filter, category: 'filter' },
  aggregate: { labelKey: 'operationAggregateLabel', icon: Sigma, category: 'aggregate' },
  field_transform: {
    labelKey: 'relationalTreeFieldTransformationStageLabel',
    icon: FunctionSquare,
    category: 'project',
  },
  window: { labelKey: 'operationWindowLabel', icon: ChartNoAxesCombined, category: 'window' },
  sort: { labelKey: 'operationSortLabel', icon: ArrowDownUp, category: 'sort' },
  fetch: { labelKey: 'operationFetchLabel', icon: ListFilter, category: 'fetch' },
  unsupported: {
    labelKey: 'operationUnsupportedLabel',
    icon: AlertTriangle,
    category: 'unsupported',
  },
} as const satisfies Record<
  Exclude<CanvasPresentationOperation, CanvasRelationalOperation>,
  CanvasRelationalOperationPresentation
>;

export function resolveCanvasRelationalOperationPresentation(operation: unknown) {
  if (typeof operation !== 'string') return canvasRelationalUnaryPresentation.unsupported;
  if (Object.hasOwn(canvasRelationalOperationPresentation, operation)) {
    return canvasRelationalOperationPresentation[operation as CanvasRelationalOperation];
  }
  return Object.hasOwn(canvasRelationalUnaryPresentation, operation)
    ? canvasRelationalUnaryPresentation[operation as keyof typeof canvasRelationalUnaryPresentation]
    : canvasRelationalUnaryPresentation.unsupported;
}

export { canvasPresentationOperationForRel } from './canvasRelationalOperationSelector';

const availabilityLabels = {
  available: 'inspectorDvtRelationalAvailable',
  'needs-predicate': 'inspectorDvtRelationalNeedsPredicate',
  'needs-input': 'relationalTreeSelectNextSourceMessage',
  'needs-schema-alignment': 'inspectorDvtRelationalNeedsSchemaAlignment',
  'target-unavailable': 'inspectorDvtRelationalTargetUnavailable',
  'read-only': 'inspectorDvtRelationalReadOnly',
  'semantically-unavailable': 'inspectorDvtRelationalUnavailable',
} as const satisfies Record<CanvasRelationalOperationChoice['availability'], keyof CanvasViewCopy>;

export function canvasRelationalAvailabilityLabel(
  availability: CanvasRelationalOperationChoice['availability'],
  copy: Pick<CanvasViewCopy, (typeof availabilityLabels)[keyof typeof availabilityLabels]>
): string {
  return copy[availabilityLabels[availability]];
}
