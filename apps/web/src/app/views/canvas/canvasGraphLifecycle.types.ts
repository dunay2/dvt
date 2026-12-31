/** Owned concern: define Canvas graph lifecycle contracts for node and edge transition components. */

import type { Edge, EdgeChange, Node, NodeChange, OnBeforeDelete } from '@xyflow/react';
import type { WorkspaceGraphAuthoringCanvasDocument } from '@dvt/contracts';

import type { CanvasDraftSession } from './canvasDraftSession';
import type { CanonicalNode } from '../../types/canonical';

export type CanvasGraphLifecycleState = {
  draftSession: CanvasDraftSession;
  nodes: Node[];
  edges: Edge[];
  selectedNodeIds: string[];
  inspectorNodeId: string | null;
};

export type CanvasGraphLifecycleNodeRemovalResult =
  | {
      outcome: 'noop';
      state: CanvasGraphLifecycleState;
    }
  | {
      outcome: 'removed';
      removedNodeName: string;
      state: CanvasGraphLifecycleState;
    };

export type CanvasGraphLifecycleNodeApi = {
  beforeDelete: (
    rules: WorkspaceGraphAuthoringCanvasDocument['publicationRequirements'],
    visible: readonly Node[]
  ) => OnBeforeDelete<Node, Edge> | undefined;
  applyLocalChanges: (nodes: Node[], changes: NodeChange[]) => Node[];
  applyChanges: (
    state: CanvasGraphLifecycleState,
    changes: NodeChange[]
  ) => CanvasGraphLifecycleState;
  remove: (
    state: CanvasGraphLifecycleState,
    nodeId: string
  ) => CanvasGraphLifecycleNodeRemovalResult;
  admitExplicit: (
    draftSession: CanvasDraftSession,
    canonicalNode: CanonicalNode
  ) => CanvasDraftSession;
};

export type CanvasGraphLifecycleEdgeApi = {
  applyChanges: (
    state: CanvasGraphLifecycleState,
    changes: EdgeChange<Edge>[]
  ) => CanvasGraphLifecycleState;
  replaceVisible: (draftSession: CanvasDraftSession, edges: Edge[]) => CanvasDraftSession;
};
