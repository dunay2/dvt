/** Owned concern: manage project-canvas worksheet identity inside the protected draft aggregate. */
import type {
  WorkspaceGraphAuthoringCanvasDocument,
  WorkspaceGraphAuthoringCanvasWorkspace,
  WorkspaceGraphAuthoringDraft,
} from '@dvt/contracts';

import type { CanvasCreateCanvasDocumentCommand } from './canvasDraftLifecycle.types';

import { projectAuthoringNodeToCanonical } from '../../services/workspace/workspaceGraphDraftProjection';
import { canOpenCanvasRelationalTreeWorkbench } from './canvasModelEligibility';

export type ProjectCanvasDocument = WorkspaceGraphAuthoringCanvasDocument & { id: string };

function slugifyCanvasIdPart(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function createCanvasIdBase(canvas: Pick<WorkspaceGraphAuthoringCanvasDocument, 'kind' | 'title'>) {
  return (
    slugifyCanvasIdPart(canvas.title) || `${slugifyCanvasIdPart(canvas.kind) || 'canvas'}-canvas`
  );
}

export function createProjectCanvasId(args: {
  canvas: Pick<WorkspaceGraphAuthoringCanvasDocument, 'kind' | 'title'>;
  existingIds: ReadonlySet<string>;
}): string {
  const base = createCanvasIdBase(args.canvas);
  if (!args.existingIds.has(base)) {
    return base;
  }

  let suffix = 2;
  while (args.existingIds.has(`${base}-${suffix}`)) {
    suffix += 1;
  }

  return `${base}-${suffix}`;
}

function toProjectCanvasDocument(
  canvas: WorkspaceGraphAuthoringCanvasDocument,
  existingIds: ReadonlySet<string>
): ProjectCanvasDocument {
  return {
    ...canvas,
    id: canvas.id ?? createProjectCanvasId({ canvas, existingIds }),
  };
}

function cloneGraphWorkspace(
  draft: WorkspaceGraphAuthoringDraft,
  canvas: ProjectCanvasDocument
): WorkspaceGraphAuthoringCanvasWorkspace {
  return {
    canvas,
    nodeIds: [...draft.nodeIds],
    nodePositions: { ...draft.nodePositions },
    nodes: draft.nodes.map((node) => ({ ...node })),
    edges: draft.edges.map((edge) => ({ ...edge })),
  };
}

export function workspaceToDraft(
  workspace: WorkspaceGraphAuthoringCanvasWorkspace,
  canvases: WorkspaceGraphAuthoringCanvasWorkspace[]
): WorkspaceGraphAuthoringDraft {
  return {
    canvas: { ...workspace.canvas },
    activeCanvasId: workspace.canvas.id,
    canvases,
    nodeIds: [...workspace.nodeIds],
    nodePositions: { ...workspace.nodePositions },
    nodes: workspace.nodes.map((node) => ({ ...node })),
    edges: workspace.edges.map((edge) => ({ ...edge })),
  };
}

function createEmptyProjectCanvasWorkspace(
  command: CanvasCreateCanvasDocumentCommand,
  existingIds: ReadonlySet<string>
): WorkspaceGraphAuthoringCanvasWorkspace {
  const canvas: ProjectCanvasDocument = {
    id: createProjectCanvasId({ canvas: command, existingIds }),
    kind: command.kind,
    title: command.title,
  };

  return {
    canvas,
    nodeIds: [],
    nodePositions: {},
    nodes: [],
    edges: [],
  };
}

export function buildInitialProjectCanvasDraft(
  command: CanvasCreateCanvasDocumentCommand
): WorkspaceGraphAuthoringDraft {
  const workspace = createEmptyProjectCanvasWorkspace(command, new Set());
  return workspaceToDraft(workspace, [workspace]);
}

export function normalizeProjectCanvasDraft(
  draft: WorkspaceGraphAuthoringDraft
): WorkspaceGraphAuthoringDraft {
  const incomingCanvases = draft.canvases ?? [];
  const existingIds = new Set(incomingCanvases.map((workspace) => workspace.canvas.id));
  const activeCanvas = toProjectCanvasDocument(draft.canvas, existingIds);
  existingIds.add(activeCanvas.id);

  const activeWorkspace = cloneGraphWorkspace(draft, activeCanvas);
  const activeCanvasId = draft.activeCanvasId ?? activeCanvas.id;
  const normalizedCanvases =
    incomingCanvases.length === 0
      ? [activeWorkspace]
      : incomingCanvases.map((workspace) =>
          workspace.canvas.id === activeCanvasId ? activeWorkspace : workspace
        );
  const hasActiveWorkspace = normalizedCanvases.some(
    (workspace) => workspace.canvas.id === activeCanvasId
  );
  const canvases = hasActiveWorkspace
    ? normalizedCanvases
    : [...normalizedCanvases, activeWorkspace];
  const selectedWorkspace =
    canvases.find((workspace) => workspace.canvas.id === activeCanvasId) ?? activeWorkspace;

  return workspaceToDraft(selectedWorkspace, canvases);
}

function hasProjectIdentity(draft: WorkspaceGraphAuthoringDraft): boolean {
  return draft.canvases != null || draft.activeCanvasId != null || draft.canvas.id != null;
}

export function preserveProjectCanvasWorkspaces(args: {
  currentDraft: WorkspaceGraphAuthoringDraft;
  baselineDraft: WorkspaceGraphAuthoringDraft | null | undefined;
}): WorkspaceGraphAuthoringDraft {
  const { currentDraft, baselineDraft } = args;
  if (!baselineDraft || !hasProjectIdentity(baselineDraft)) return currentDraft;

  // Only the active projection owns publication policy, including its removal.
  const {
    publicationRequirements: _requirements,
    publicationStages: _stages,
    ...savedMetadata
  } = baselineDraft.canvas;
  return normalizeProjectCanvasDraft({
    ...currentDraft,
    canvas: {
      ...savedMetadata,
      ...currentDraft.canvas,
    },
    activeCanvasId: baselineDraft.activeCanvasId ?? currentDraft.canvas.id,
    canvases: baselineDraft.canvases,
  });
}

export function listProjectCanvasDocuments(
  draft: WorkspaceGraphAuthoringDraft | null | undefined
): ProjectCanvasDocument[] {
  if (draft == null) {
    return [];
  }

  if (draft.canvases != null && draft.canvases.length > 0) {
    return draft.canvases.map((workspace) => workspace.canvas);
  }

  return [toProjectCanvasDocument(draft.canvas, new Set())];
}

export function resolveActiveProjectCanvasId(
  draft: WorkspaceGraphAuthoringDraft | null | undefined
): string | null {
  if (draft == null) {
    return null;
  }

  return (
    draft.activeCanvasId ?? draft.canvas.id ?? listProjectCanvasDocuments(draft)[0]?.id ?? null
  );
}

export function buildDraftWithCreatedProjectCanvas(args: {
  currentDraft: WorkspaceGraphAuthoringDraft;
  command: CanvasCreateCanvasDocumentCommand;
}): WorkspaceGraphAuthoringDraft {
  const normalizedDraft = normalizeProjectCanvasDraft(args.currentDraft);
  const existingIds = new Set(normalizedDraft.canvases?.map((workspace) => workspace.canvas.id));
  const nextWorkspace = createEmptyProjectCanvasWorkspace(args.command, existingIds);

  return workspaceToDraft(nextWorkspace, [...(normalizedDraft.canvases ?? []), nextWorkspace]);
}

export type ProjectCanvasSelectionGuard = Readonly<{
  requiredModelId?: string | undefined;
  stillCurrent: () => boolean;
  onRejected: () => void;
}>;

export type SelectProjectCanvas<Result = void> = (
  canvasId: string,
  onSelected?: () => void,
  guard?: ProjectCanvasSelectionGuard
) => Result;

function ownsModel(workspace: WorkspaceGraphAuthoringCanvasWorkspace, id: string): boolean {
  if (!workspace.nodeIds.includes(id)) return false;
  const nodes = workspace.nodes.filter((node) => node.id === id);
  return (
    nodes.length === 1 &&
    canOpenCanvasRelationalTreeWorkbench(projectAuthoringNodeToCanonical(nodes[0]!))
  );
}

export function buildDraftWithSelectedProjectCanvas(args: {
  currentDraft: WorkspaceGraphAuthoringDraft;
  canvasId: string;
  requiredModelId?: string | undefined;
}): WorkspaceGraphAuthoringDraft | null {
  const { canvases = [] } = normalizeProjectCanvasDraft(args.currentDraft);
  const matching = canvases.filter((workspace) => workspace.canvas.id === args.canvasId);
  if (matching.length !== 1) return null;
  const target = matching[0]!;
  if (args.requiredModelId != null && !ownsModel(target, args.requiredModelId)) return null;
  return workspaceToDraft(target, canvases);
}
