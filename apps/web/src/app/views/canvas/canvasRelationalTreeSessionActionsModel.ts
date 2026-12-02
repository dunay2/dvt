/**
 * Owned concern: project the current edit transaction into passive session-action presentation.
 * @baseline GH-3629: command admission and navigation remain with their existing owners.
 * @decision Derive labels, rejection copy and control posture from one explicit snapshot.
 * @consequence Rendering has no transaction authority or temporal state machine.
 */
import type {
  CanvasRelationalTreeApplyResult,
  CanvasRelationalTreeWorkbenchCopy,
  RelationalApplyRejection,
} from './canvasRelationalTreeWorkbench.types';
import { resolveCanvasSemanticEditorCopy } from './canvasSemanticEditorCopy';
import { formatCanvasDraftApplyRejection } from './canvasDraftRejectionCopy';

type CanvasRelationalTreeSessionActionsState = Readonly<{
  active: boolean;
  canApply: boolean;
  applying: boolean;
  hasAppliedOutput: boolean;
  hasUnappliedChanges: boolean;
  applyRejection: RelationalApplyRejection | null;
  pendingNavigation: boolean;
}>;

export type CanvasRelationalTreeSessionActionsBinding = Readonly<{
  onApply: () => CanvasRelationalTreeApplyResult | Promise<CanvasRelationalTreeApplyResult>;
  onCancel: () => void;
  onStay: () => void;
  onDiscard: () => void;
  onApplyAndNavigate: () => void;
}>;

export type CanvasRelationalTreeSqlInspection =
  'saved' | 'unapplied' | 'blocked' | 'saving' | 'unavailable';

export type CanvasRelationalTreeSessionActionsModel =
  | Readonly<{ kind: 'hidden'; sqlInspection: 'unavailable' }>
  | Readonly<{
      kind: 'active';
      applyLabel: string;
      cancelLabel: string;
      applyDisabled: boolean;
      sqlInspection: CanvasRelationalTreeSqlInspection;
      draftLabel: string | null;
      rejectionMessage: string | null;
      decision: Readonly<{ open: boolean; canApply: boolean }>;
    }>;

function resolveSqlInspection(
  state: CanvasRelationalTreeSessionActionsState
): CanvasRelationalTreeSqlInspection {
  if (state.applying) return 'saving';
  if (state.hasUnappliedChanges) return state.canApply ? 'unapplied' : 'blocked';
  return state.hasAppliedOutput ? 'saved' : 'unavailable';
}

export function buildCanvasRelationalTreeSessionActionsModel(
  state: CanvasRelationalTreeSessionActionsState,
  copy: Pick<
    CanvasRelationalTreeWorkbenchCopy,
    'inspectorDvtRelationalApply' | 'inspectorDvtRelationalCancel'
  >,
  language: string
): CanvasRelationalTreeSessionActionsModel {
  if (!state.active) return { kind: 'hidden', sqlInspection: 'unavailable' };
  const sqlInspection = resolveSqlInspection(state);
  const localCopy = resolveCanvasSemanticEditorCopy(language);
  return {
    kind: 'active',
    applyLabel: copy.inspectorDvtRelationalApply,
    cancelLabel: copy.inspectorDvtRelationalCancel,
    applyDisabled: sqlInspection !== 'unapplied',
    sqlInspection,
    draftLabel: state.hasUnappliedChanges ? localCopy.draft : null,
    rejectionMessage:
      state.applyRejection == null
        ? null
        : formatCanvasDraftApplyRejection(state.applyRejection, localCopy, language),
    decision: { open: state.pendingNavigation, canApply: state.canApply },
  };
}
