/** Own initial Model preparation and hand off only an admitted canonical identity. */
import { useCallback, useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import { useAuthorizationStore } from '../../../stores/authorizationStore';
import { useWorkspaceDbtProjectContext } from '../../code/useWorkspaceDbtProjectContext';
import type { CanvasShellProps } from '../canvasShell.types';
import { canvasResourceKind } from '../canvasResourceKind';
import { projectCanvasExplorerFileModels } from '../explorer/canvasExplorerItems';
import type { useCanvasModelSelection } from '../useCanvasModelSelection';
import { focusAfterCanvasNavigation } from '../useCanvasWorkbenchFocus';
import { readFirstModelDraft, retainFirstModelDraft } from './firstModelDraftStorage';

type Draft = Readonly<{ address: string; name: string; admittedId?: string }>;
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

function useStartFirstModelDraft(
  address: string | null,
  mayStart: boolean,
  retain: Dispatch<SetStateAction<Draft | null>>
) {
  return useCallback((): boolean => {
    if (address == null || !mayStart) return false;
    const name = readFirstModelDraft(address) ?? '';
    retain((current) => (current?.address === address ? current : { address, name }));
    focusAfterCanvasNavigation('[data-slot="canvas-first-model-name"]');
    return true;
  }, [address, mayStart, retain]);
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
    const admittedId = createNode(registration, undefined, { name });
    if (admittedId != null) retain({ ...draft, admittedId });
  };
}

export function useCanvasFirstModelDraft({
  model,
  ...admission
}: Admission & Readonly<{ model: DraftOwner }>) {
  const address = useDraftAddress(model.scopeKey);
  const { registration, mayStart } = useFirstModelAdmission(admission);
  const [retained, setRetained] = useState<Draft | null>(null);
  const draft = retained?.address === address ? retained : null;
  const clearDraft = useCallback(() => setRetained(null), []);
  useOpenAdmittedModel(draft, model, clearDraft);
  const openDraft = useStartFirstModelDraft(address, mayStart, setRetained);

  return {
    draft,
    openDraft,
    rename(name: string): void {
      if (draft == null) return;
      retainFirstModelDraft(draft.address, name);
      setRetained({ ...draft, name });
    },
    incorporate: bindFirstModelIncorporation({
      draft,
      registration,
      createNode: admission.createNode,
      retain: setRetained,
    }),
  };
}
