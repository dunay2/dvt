/**
 * Owned concern: define type-only contracts for retained Explorer composition and navigation.
 * Reason: contract consumers must not depend on JSX display metadata or template ownership.
 * Corner invariant: the Elements body and the Elements/Git actions remain distinct from catalogue commands.
 */
import type { DragEvent, KeyboardEvent, ReactNode, RefObject } from 'react';
import type { useCanvasExplorerResize } from './useCanvasExplorerResize';
import type {
  CanvasInspectorCommand,
  CanvasInspectorResource,
} from '../../../stores/canvasInspectorTarget';
import type { resolveCanvasExplorerCopy } from './canvasExplorerCopy';
import type { CanvasExplorerItem } from './canvasExplorerItems';

export type CanvasExplorerCopy = ReturnType<typeof resolveCanvasExplorerCopy>;
export type CanvasExplorerNavigationAction = 'elements' | 'git';
export type CanvasExplorerActivityRail = Readonly<{ codeVisible: boolean }>;
export type CanvasExplorerHeading = Readonly<{ label: string; contextLabel?: string }>;
export type CanvasExplorerConnectionsView = Readonly<{
  open: boolean;
  selectedId: string | null;
  expandedIds: ReadonlySet<string>;
}>;
export type CanvasExplorerConnectionsPresentation = Readonly<{
  value: CanvasExplorerConnectionsView;
  update: (change: (value: CanvasExplorerConnectionsView) => CanvasExplorerConnectionsView) => void;
}>;
export type CanvasExplorerCatalogPresentation = Readonly<{
  query: string;
  open: boolean;
  sourcesOpen: boolean;
  expandedIds: ReadonlySet<string>;
  connections: CanvasExplorerConnectionsPresentation;
  onQuery: (query: string) => void;
  onOpenChange: (open: boolean) => void;
  onSourcesOpenChange: (open: boolean) => void;
  onToggleDetails: (id: string) => void;
}>;

export type CanvasProjectElementsInput = Readonly<{
  enabled: boolean;
  items: readonly CanvasExplorerItem[];
  canCreateInstances?: boolean;
  onInspectNode: CanvasInspectorCommand;
  inspectorTarget?: CanvasInspectorResource | null;
  catalogueScopeKey?: string;
  presentation?: CanvasExplorerCatalogPresentation;
  onDragStart?: (id: string, event: DragEvent<HTMLButtonElement>) => void;
  modelCompositionScope?: string;
  sqlReferenceScopeKey?: string;
  onAddModel?: (opener: HTMLButtonElement) => void;
  onRemoveEmptyModel?: (id: string) => void;
  onImport?: () => void;
  connections?: ReactNode;
}>;

export type CanvasExplorerProjectWorkspace = Readonly<{
  projectRoot?: string;
  onActivate: () => Promise<boolean>;
  onCanvas: () => void;
  renderElements?: (input: CanvasProjectElementsInput) => ReactNode;
}>;

export type CanvasExplorerTemplateProps = Readonly<{
  id: string;
  active: 'elements' | null;
  visible: boolean;
  dock: ReturnType<typeof useCanvasExplorerResize>;
  copy: CanvasExplorerCopy;
  heading?: CanvasExplorerHeading;
  rootRef?: RefObject<HTMLDivElement>;
  elements: ReactNode;
  hasProjectFiles: boolean;
  children: ReactNode;
  workspaceTask?: ReactNode;
  activityRail?: CanvasExplorerActivityRail;
  shellOwned?: boolean;
  onToggle: (action: CanvasExplorerNavigationAction) => void;
  onKeyToggle: (
    action: CanvasExplorerNavigationAction,
    event: KeyboardEvent<HTMLButtonElement>
  ) => void;
  onCollapse: () => void;
  onClose: () => void;
}>;
