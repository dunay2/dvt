/** One selected sample shared by card, inspector and Data drawer. */
import type { useCanvasModelDataQuery } from './useCanvasModelDataQuery';
import { createContext } from 'react';
import type { ICanvasTransformDataSampleQueryPort } from '../../ports/canvasDataSample';
import type { CanvasModelPreviewPreparation } from './canvasDraftLifecycle.types';
import type { CanvasSourceDataSampleTarget } from './canvasSourceDataSample';
import type { CanvasRelationalTreeNode } from './canvasRelationalTreeProjection';

export type OperationSample = ReturnType<typeof useCanvasModelDataQuery> &
  Readonly<{ stale: boolean }>;
export type SampleSurface = 'drawer' | 'inspector';

export type OperationSelection = Readonly<{
  modelName: string;
  pendingId?: string | null;
  node: CanvasRelationalTreeNode | null;
  ordinal: number;
  select: (relationId: string) => void;
}>;

export type CanvasOperationPreviewPorts = Readonly<{
  canvasId: string;
  query?: ICanvasTransformDataSampleQueryPort;
  preparePreview?: CanvasModelPreviewPreparation;
  dataHost?: HTMLDivElement | null;
  onOpenData?: () => void;
  onExecuteSource?: (
    nodeId: string,
    target: CanvasSourceDataSampleTarget,
    selectedFieldNames?: readonly string[]
  ) => void;
  sourceOutputFieldsByRelationId?: ReadonlyMap<string, readonly string[]>;
  connectedModelRelationIds?: readonly string[];
  inputRevision?: string;
  unavailableRelationIds?: ReadonlySet<string>;
}>;

export const CanvasOperationPreviewContext = createContext<
  | (CanvasOperationPreviewPorts &
      Readonly<{
        nodeId: string;
        semanticDigest: string | null;
        outputPlanRelationIds: ReadonlySet<string>;
        canEditModel: boolean;
        unapplied: boolean;
        available: boolean;
        current: Readonly<{ relationId: string; data: OperationSample }> | null;
        execute: (relationId: string, surface?: SampleSurface) => void;
      }>)
  | null
>(null);
