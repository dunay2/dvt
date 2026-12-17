/** Own initial Model preparation and hand off only an admitted canonical identity. */
import { useCallback, useEffect } from 'react';
import { useAuthorizationStore } from '../../../stores/authorizationStore';
import { useWorkspaceDbtProjectContext } from '../../code/useWorkspaceDbtProjectContext';
import type { CanvasShellProps } from '../canvasShell.types';
import { canvasResourceKind } from '../canvasResourceKind';
import { projectCanvasExplorerFileModels } from '../explorer/canvasExplorerItems';
import type { useCanvasModelSelection } from '../useCanvasModelSelection';
import { retainFirstModelDraft } from './firstModelDraftStorage';
import { useRetainedFirstModelDraft } from './useRetainedFirstModelDraft';

type Draft = NonNullable<ReturnType<typeof useRetainedFirstModelDraft>['draft']>;
type DraftOwner = Pick<
  ReturnType<typeof useCanvasModelSelection>,
  'scopeKey' | 'open' | 'modelIds'
>;
type Admission = Readonly<{
  panels: CanvasShellProps['panels'];
  routeState: CanvasShellProps['chromeState']['routeState'];
  projectRoot?: string;
  fileCatalogueEnabled: boolean;
  createNode: CanvasShellProps['graphCommands']['onCreateAuthoringNode'];
}>;

const authoringRouteStates = new Set(['empty', 'ready']);

function useDraftAddress(scopeKey: string | null): string | null {
  const principalId = useAuthorizationStore((state) => state.principalId);
  if (principalId == null || scopeKey == null) return null;
  return JSON.stringify([principalId, scopeKey]);
}

function resolveModelRegistration({ panels, routeState, createNode }: Admission) {
  if (createNode == null || !authoringRouteStates.has(routeState)) return undefined;
  return panels.authoringNodeKinds.find(({ kind }) => kind === 'dvt:transform');
}

function useFirstModelAdmission(admission: Admission) {
  const { panels, projectRoot, fileCatalogueEnabled } = admission;
  const registration = resolveModelRegistration(admission);
  const existingModel = panels.inspectorGraphNodes.some(
    (node) => canvasResourceKind(node) === 'model'
  );
  const canInspect = registration != null && !existingModel;
  const files = useWorkspaceDbtProjectContext({
    enabled: canInspect && fileCatalogueEnabled,
    projectRoot,
  });
  const models = files.projection == null ? [] : projectCanvasExplorerFileModels(files.projection);
  const ready = !files.loading && !files.unavailable;
  return { registration, mayStart: canInspect && ready && models.length === 0 };
}

function useOpenAdmittedModel(draft: Draft | null, model: DraftOwner, clear: () => void) {
  const { modelIds, open } = model;
  useEffect(() => {
    if (draft?.admittedId == null || !modelIds.has(draft.admittedId)) return;
    retainFirstModelDraft(draft.address, null);
    clear();
    open(draft.admittedId, 'semantic');
  }, [clear, draft, modelIds, open]);
}

function bindFirstModelIncorporation({
  draft,
  registration,
  createNode,
  retain,
}: Readonly<{
  draft: Draft | null;
  registration: ReturnType<typeof resolveModelRegistration>;
  createNode: Admission['createNode'];
  retain: (draft: Draft) => void;
}>) {
  if (draft == null || draft.admittedId != null) return undefined;
  if (registration == null || createNode == null) return undefined;
  return (name: string): void => {
    const admittedId = createNode(registration, undefined, {
      name,
      sourceDefinitionIds: draft.sourceIds,
    });
    if (admittedId != null) retain({ ...draft, admittedId });
  };
}

export function useCanvasFirstModelDraft({
  model,
  ...admission
}: Admission & Readonly<{ model: DraftOwner }>) {
  const address = useDraftAddress(model.scopeKey);
  const { registration, mayStart } = useFirstModelAdmission(admission);
  const { draft, setRetained, ...actions } = useRetainedFirstModelDraft(address, mayStart);
  const clearDraft = useCallback(() => setRetained(null), []);
  useOpenAdmittedModel(draft, model, clearDraft);

  return {
    ...actions,
    draft,
    sources: admission.panels.inspectorGraphNodes.filter((node) =>
      draft?.sourceIds.includes(node.id)
    ),
    incorporate: bindFirstModelIncorporation({
      draft,
      registration,
      createNode: admission.createNode,
      retain: setRetained,
    }),
  };
}
