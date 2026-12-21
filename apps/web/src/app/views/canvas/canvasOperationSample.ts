/** Active Model sample contract shared by the card and the Data drawer. */
import { createContext } from 'react';
import type { ICanvasTransformDataSampleQueryPort } from '../../ports/canvasDataSample';
import type { CanvasModelPreviewPreparation } from './canvasDraftLifecycle.types';
import type { CanvasSourceDataSampleTarget } from './canvasSourceDataSample';
import type { CanvasRelationalTreeNode } from './canvasRelationalTreeProjection';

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
        execute: (relationId: string) => void;
      }>)
  | null
>(null);
