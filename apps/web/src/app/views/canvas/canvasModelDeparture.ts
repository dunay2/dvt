/** Resolve both editor decisions against the same selection and navigation lifetime. */
import type { RefObject } from 'react';
import type { WorkspaceScope } from '../../ports/sessionContext';
import type { CanvasModelWorkspaceTabContribution } from './canvasWorkspaceMenuContributionStore';
import type {
  CanvasShellCanvasCommands,
  CanvasShellContextualWorkbench,
} from './canvasShell.types';
import type { ProjectCanvasSelectionGuard } from './canvasProjectCanvasLifecycle';
import type { OpenModel } from './canvasWorkspaceTabs';

export type DocumentNavigation = CanvasShellCanvasCommands & {
  closeCode?: CanvasShellContextualWorkbench['requestClose'];
};

export type CurrentModelSelection = DocumentNavigation & {
  owner: object;
  modelIds: ReadonlySet<string>;
  opened: readonly OpenModel[];
  selectedId: string | null;
  workspaceScope?: WorkspaceScope;
};

export type Departure = (latest: CurrentModelSelection) => void;

type DepartureIntent = Readonly<{
  depart: Departure;
  guard?: ProjectCanvasSelectionGuard | undefined;
  closeCode?: boolean;
}>;

function sameSelection(current: CurrentModelSelection | null, expected: CurrentModelSelection) {
  return current?.owner === expected.owner && current.selectedId === expected.selectedId;
}

function currentDeparture(
  current: RefObject<CurrentModelSelection>,
  state: CurrentModelSelection,
  intent: DepartureIntent
) {
  const { guard, depart } = intent;
  let settled = false;
  function isCurrent(): boolean {
    if (settled || !sameSelection(current.current, state)) return false;
    return guard?.stillCurrent() ?? true;
  }
  function stay(): void {
    if (settled) return;
    settled = true;
    guard?.onRejected();
  }
  function resume(): void {
    const latest = current.current;
    if (!latest || !isCurrent()) return stay();
    settled = true;
    depart(latest);
  }
  return { isCurrent, resume, stay };
}

function leaveCode(
  close: DocumentNavigation['closeCode'],
  request: ReturnType<typeof currentDeparture>
): void {
  if (!request.isCurrent()) return request.stay();
  if (!close) return request.resume();
  void close(request.isCurrent).then(
    (closed) => (closed ? request.resume() : request.stay()),
    request.stay
  );
}

export function guardModelDeparture(
  current: RefObject<CurrentModelSelection>,
  state: CurrentModelSelection,
  tab: CanvasModelWorkspaceTabContribution | null,
  intent: DepartureIntent
): void {
  const request = currentDeparture(current, state, intent);
  const continueAfterModel = intent.closeCode
    ? () => leaveCode(current.current?.closeCode, request)
    : request.resume;
  if (tab == null) continueAfterModel();
  else tab.onClose(continueAfterModel, request.stay);
}
