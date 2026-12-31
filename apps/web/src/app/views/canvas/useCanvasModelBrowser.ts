/**
 * Owned concern: reveal project browsing and delegate selection to existing scoped navigation.
 * @baseline ADR-0069: view intent is presentation state, never a Model aggregate or write command.
 * @decision Register scoped rail callbacks and reuse guarded Model replacement and inspection.
 * @consequence View shortcuts reuse the current selection and never author graph state.
 * @version 1.1.0
 */
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useUiLayoutStore } from '../../stores/uiLayoutStore';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import type { WorkspaceScope } from '../../ports/sessionContext';
import type {
  CanvasInspectorCommand,
  CanvasInspectorRequest,
  CanvasInspectorResource,
} from '../../stores/canvasInspectorTarget';
import {
  useCanvasWorkspaceMenuContributionStore,
  type CanvasModelView,
} from './canvasWorkspaceMenuContributionStore';
import type { useCanvasModelSelection } from './useCanvasModelSelection';
import type { CanonicalNode } from '../../types/canonical';
import {
  resolveCanvasModelNavigationTarget,
  resolveCanvasModelViewEntry,
  type CanvasModelNavigationContext,
} from './canvasModelNavigationTarget';
import { resolveCanvasExplorerCopy } from './explorer/canvasExplorerCopy';
import { projectCanvasExplorerModels } from './explorer/canvasExplorerItems';
import {
  canvasExplorerCatalogueScopeKey,
  useCanvasExplorerCatalogPresentation,
} from './explorer/useCanvasExplorerCatalogPresentation';
import { readCanvasModelNavigationPreference } from './canvasModelNavigationPreference';
import { resolveCanvasSemanticEditorCopy } from './canvasSemanticEditorCopy';
import { resolveCanvasViewCopy } from './canvasCopyCatalog';

function readCanvasModelTab(canvasId: string | null) {
  const tab = useCanvasWorkspaceMenuContributionStore.getState().modelTab;
  if (tab?.canvasId !== canvasId) return null;
  return {
    view: tab.active ? tab.views?.active : undefined,
    browsingDisabled: tab.views?.disabled === true,
    editorId: tab.active ? tab.nodeId : undefined,
  };
}

function requestedModelId(request: CanvasInspectorRequest, modelIds: ReadonlySet<string>) {
  if (typeof request !== 'string' && request.kind !== 'canonical-node') return null;
  const nodeId = typeof request === 'string' ? request : request.nodeId;
  return modelIds.has(nodeId) ? nodeId : null;
}

function requestedSource(
  request: CanvasInspectorRequest,
  catalogue: ReturnType<typeof projectCanvasExplorerModels>
) {
  if (typeof request === 'string' || request.kind !== 'canonical-node') return false;
  return catalogue.some((item) => item.id === request.nodeId && item.resourceKind === 'source');
}

export function useCanvasModelBrowser({
  canvasId,
  workspaceScope,
  nodes,
  model,
  projectRoot,
  catalogueUnavailable = false,
  inspectorTarget,
  showCanvas,
  onInspect,
  openFirstModelDraft,
}: Readonly<{
  canvasId: string | null;
  workspaceScope?: WorkspaceScope;
  nodes: readonly CanonicalNode[];
  model: ReturnType<typeof useCanvasModelSelection>;
  projectRoot?: string;
  catalogueUnavailable?: boolean;
  inspectorTarget?: CanvasInspectorResource | null;
  showCanvas: () => void;
  onInspect: CanvasInspectorCommand;
  openFirstModelDraft?: () => boolean;
}>) {
  const [choice, setChoice] = useState<Readonly<{
    owner: object;
    mode: CanvasModelView;
    firstDraft?: true;
  }> | null>(null);
  const navigationKey = model.scopeKey ?? JSON.stringify([canvasId, projectRoot]);
  const catalogue = useMemo(
    () => projectCanvasExplorerModels(nodes, canvasId ?? undefined),
    [nodes, canvasId]
  );
  const cataloguePresentation = useCanvasExplorerCatalogPresentation(
    canvasExplorerCatalogueScopeKey(workspaceScope, projectRoot)
  );
  const language = useApplicationLanguageStore((state) => state.language);
  const resourceLabels = resolveCanvasExplorerCopy(language);
  const owner = useMemo(
    function createBrowserOwner() {
      return {};
    },
    [navigationKey, catalogueUnavailable]
  );
  const [pendingContext, setPendingContext] = useState<Readonly<{
    owner: object;
    view: CanvasModelView;
    contexts: readonly CanvasModelNavigationContext[];
  }> | null>(null);
  const currentOwner = useRef<object | null>(null);
  useLayoutEffect(() => {
    currentOwner.current = owner;
    return () => {
      currentOwner.current = null;
    };
  }, [owner]);
  const mode = choice?.owner === owner ? choice.mode : null;
  const selectedId = model.selected?.id;
  const browserCanvasId = catalogueUnavailable ? null : canvasId;
  const revealCanvas = useCallback(() => {
    showCanvas();
    model.setActive(false);
  }, [showCanvas, model.setActive]);
  const reportInspectionFailure = useCallback(() => {
    if (currentOwner.current === owner)
      toast.error(resolveCanvasViewCopy(language).routeErrorTitle);
  }, [language, owner]);
  const onCanvas = useCallback(
    function showBrowserCanvas() {
      if (currentOwner.current !== owner) return;
      setChoice(null);
      setPendingContext(null);
      revealCanvas();
    },
    [owner, revealCanvas]
  );
  const onSelect = useCallback(
    (
      request: CanvasInspectorRequest,
      preferredTab?: string | null,
      requestedView?: CanvasModelView
    ) => {
      if (currentOwner.current !== owner) return false;
      const tab = model.active ? readCanvasModelTab(canvasId) : null;
      if (preferredTab === 'overview' && requestedSource(request, catalogue)) {
        if (tab?.browsingDisabled || catalogueUnavailable) return false;
        revealCanvas();
        return onInspect(request, preferredTab);
      }
      const editorView = tab?.view;
      const view = requestedView ?? editorView ?? mode;
      const nodeId = requestedModelId(request, model.modelIds);
      if (view != null && nodeId != null) {
        const target = resolveCanvasModelNavigationTarget(nodeId, nodes, selectedId);
        if (target.kind === 'contexts')
          setPendingContext({ owner, view, contexts: target.contexts });
        else model.open(target.nodeId, view);
        return true;
      }
      if (view === 'semantic') {
        toast.info(resolveCanvasSemanticEditorCopy(language).semanticEditorUnavailable);
        return false;
      }
      revealCanvas();
      return onInspect(request, preferredTab ?? (view === 'sql' ? 'code' : null));
    },
    [
      owner,
      canvasId,
      catalogue,
      catalogueUnavailable,
      mode,
      language,
      model.active,
      nodes,
      model.modelIds,
      selectedId,
      model.open,
      revealCanvas,
      onInspect,
    ]
  );
  const revealFallback = useCallback(
    (view: CanvasModelView) => {
      if (view === 'semantic' && openFirstModelDraft?.())
        setChoice({ owner, mode: view, firstDraft: true });
      else if (view === 'semantic' && !catalogue.some((item) => item.resourceKind !== 'source'))
        setChoice(null);
      revealCanvas();
    },
    [catalogue, openFirstModelDraft, owner, revealCanvas]
  );
  const onBrowse = useCallback(
    function browseModelView(view: CanvasModelView) {
      if (currentOwner.current !== owner) return;
      if (browserCanvasId == null) return;
      const currentTab = readCanvasModelTab(browserCanvasId);
      if (currentTab?.browsingDisabled) return;

      setChoice({ owner, mode: view });
      setPendingContext(null);
      useUiLayoutStore.getState().dispatchCanvasExplorer({ type: 'expand' });
      const request = resolveCanvasModelViewEntry({
        view,
        nodes,
        catalogue,
        modelIds: model.modelIds,
        activeEditorId: currentTab?.editorId,
        inspected: inspectorTarget,
        selectedId: selectedId,
        rememberedId: readCanvasModelNavigationPreference(model.scopeKey),
        query: cataloguePresentation.query,
        resourceLabels,
      });
      if (request != null) {
        Promise.resolve(onSelect(request, null, view)).catch(reportInspectionFailure);
      } else {
        revealFallback(view);
      }
    },
    [
      browserCanvasId,
      owner,
      catalogue,
      nodes,
      inspectorTarget,
      selectedId,
      model.modelIds,
      model.scopeKey,
      cataloguePresentation.query,
      resourceLabels,
      reportInspectionFailure,
      onSelect,
      revealFallback,
    ]
  );
  useLayoutEffect(
    function registerBrowserContribution() {
      if (browserCanvasId == null) return;
      const browser = { canvasId: browserCanvasId, mode, onBrowse, onCanvas };
      const store = useCanvasWorkspaceMenuContributionStore.getState();
      store.registerModelBrowser(browser);
      return () => store.clearModelBrowser(browser);
    },
    [browserCanvasId, mode, onBrowse, onCanvas]
  );
  const picker = pendingContext?.owner === owner ? pendingContext : null;
  const contexts = picker?.contexts.filter((item) => model.modelIds.has(item.nodeId)) ?? [];
  const selectContext = (nodeId: string): void => {
    if (picker?.owner !== currentOwner.current) return;
    if (!contexts.some((item) => item.nodeId === nodeId)) return;
    setPendingContext(null);
    model.open(nodeId, picker.view);
  };
  return {
    scopeKey: model.scopeKey,
    explorerItems: catalogue.filter(
      (item) => item.resourceKind === 'source' || model.modelIds.has(item.id)
    ),
    onBrowse,
    cataloguePresentation,
    mode,
    firstModelDraftVisible: choice?.owner === owner && choice.firstDraft === true,
    onSelect,
    contexts,
    selectContext,
    cancelContext: () => {
      if (currentOwner.current === owner) setPendingContext(null);
    },
  };
}
