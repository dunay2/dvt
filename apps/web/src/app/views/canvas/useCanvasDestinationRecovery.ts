/** Reconcile the current card and the inspector with the last acknowledged Canvas revision. */
import { isDraftSaveFailure } from './canvasDraftSaveFailure';
import { useLayoutEffect, useMemo, useSyncExternalStore } from 'react';
import { useAuthorizationStore } from '../../stores/authorizationStore';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import {
  DestinationJournal,
  destinationJournalKey,
  readDestination,
  sameDestination,
  type Destination,
} from './canvasDestinationJournal';
import { materializationCopyEn } from './canvasMaterializationCopy.en';
import { materializationCopyEs } from './canvasMaterializationCopy.es';
import { openMaterializationProperties } from './canvasModalHostPropsBuilder';
import type { useCanvasController } from './useCanvasController';
import { canConfigureNativeMaterialization } from './canvasDvtMaterializationPolicy';

type Controller = ReturnType<typeof useCanvasController>;

function savedNodes({ acknowledgedDraft, activeCanvasId }: Controller) {
  const draft = acknowledgedDraft?.draft;
  const current = draft?.canvases?.find((entry) => entry.canvas.id === activeCanvasId);
  if (current) return current.nodes;
  return draft?.canvas.id === activeCanvasId ? draft?.nodes : undefined;
}

function reconcileDestinations(controller: Controller, journal: DestinationJournal) {
  const saved = savedNodes(controller);
  if (!saved) return;
  const byId = new Map(saved.map((node) => [node.id, node]));
  for (const node of controller.inspectorGraphNodes) {
    if (!canConfigureNativeMaterialization(node)) continue;
    const savedNode = byId.get(node.id);
    if (!savedNode) continue;
    const confirmed = readDestination(savedNode.metadata?.config ?? {});
    const current = readDestination(node.metadata?.config ?? {});
    reconcileCard(journal, node.id, current, confirmed);
  }
}
function reconcileCard(
  journal: DestinationJournal,
  id: string,
  current?: Destination,
  confirmed?: Destination
) {
  if (!current || !confirmed) return;
  if (sameDestination(current, confirmed)) journal.confirm(id, confirmed);
  else if (!journal.snapshot().has(id)) journal.write(id, current);
}

export function useCanvasDestinationRecovery(controller: Controller) {
  const user = useAuthorizationStore((state) => state.principalId);
  const language = useApplicationLanguageStore((state) => state.language);
  const copy = language.startsWith('es') ? materializationCopyEs : materializationCopyEn;
  const key = destinationJournalKey(user, controller.workspaceScope, controller.activeCanvasId);
  const journal = useMemo(() => new DestinationJournal(key), [key]);
  const pending = useSyncExternalStore(journal.subscribe, journal.snapshot);
  useLayoutEffect(() => reconcileDestinations(controller, journal), [controller, journal]);
  const ids = new Set(
    controller.inspectorGraphNodes.filter((node) => pending.has(node.id)).map((node) => node.id)
  );
  const open = (id: string) => openMaterializationProperties(controller, id);
  const label = isDraftSaveFailure(controller.draftSaveStatus) ? copy.failed : copy.pending;
  const [first] = ids;
  return {
    journal,
    notice: { ids, label, review: copy.review, open },
    controller: first ? guardDestination(controller, () => open(first), label) : controller,
  };
}

function guardDestination(controller: Controller, review: () => void, message: string): Controller {
  return {
    ...controller,
    canStartRun: false,
    handlePreviewExecutionPlan: async () => review(),
    handleStartRun: async () => review(),
    flushDraftForExecution: async () => ({ ok: false, message }),
  };
}
