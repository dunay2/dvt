/** Owned concern: orchestrate one propose/apply/revert dbt YAML description transaction. */
import type {
  DbtYamlDescriptionAppliedReceipt,
  DbtYamlDescriptionEditProposal,
} from '@dvt/contracts';
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import { useEffect, useRef, useState } from 'react';

import {
  DbtYamlDescriptionEditError,
  type DbtYamlDescriptionEditFailure,
  type IDbtYamlDescriptionEditPort,
} from '../../ports/dbtYamlDescriptionEdit';
import { createBrowserIdempotencyKey } from '../../services/idempotency/createBrowserIdempotencyKey';
import type { DbtYamlDescriptionEditorCopy } from './dbtYamlDescriptionEditorCopy';
import {
  createDbtYamlDescriptionEditorState,
  hasDbtYamlDescriptionChanges,
  normalizeDbtYamlDescriptionDraft,
  type DbtYamlDescriptionEditorState,
} from './dbtYamlDescriptionEditorModel';

type UseDbtYamlDescriptionEditorOptions = Readonly<{
  canvasId: string;
  resourceUniqueId: string;
  currentDescription: string | null;
  port: IDbtYamlDescriptionEditPort;
  copy: DbtYamlDescriptionEditorCopy;
  onProjectChanged: () => Promise<void>;
  onReloadLatest: () => Promise<string | null>;
}>;

type Mutation = 'apply' | 'revert';
type Session = {
  resourceUniqueId: string;
  revision: number;
  keys: Record<Mutation, Map<string, string>>;
};

type Editor = Readonly<{
  options: UseDbtYamlDescriptionEditorOptions;
  state: DbtYamlDescriptionEditorState;
  setState: Dispatch<SetStateAction<DbtYamlDescriptionEditorState>>;
  session: MutableRefObject<Session>;
}>;

type StatePatch = Partial<DbtYamlDescriptionEditorState>;
type RecoveryPhase = 'editing' | 'reviewing' | 'applied';

const failurePresentation = {
  'revision-conflict': ['conflict', 'revisionConflictMessage'],
  'proposal-conflict': ['conflict', 'proposalConflictMessage'],
  'idempotency-conflict': ['conflict', 'idempotencyConflictMessage'],
  'resource-unavailable': ['retry', 'resourceUnavailableMessage'],
  'resource-unsupported': ['retry', 'resourceUnsupportedMessage'],
  'document-invalid': ['retry', 'documentInvalidMessage'],
  'authentication-required': ['retry', 'unauthorizedMessage'],
  'permission-denied': ['retry', 'forbiddenMessage'],
  'connection-unavailable': ['retry', 'networkMessage'],
  unknown: ['retry', 'unknownFailureMessage'],
} as const satisfies Record<
  DbtYamlDescriptionEditFailure,
  readonly ['conflict' | 'retry', keyof DbtYamlDescriptionEditorCopy]
>;

function update(editor: Editor, fields: StatePatch): void {
  editor.setState((current) => ({ ...current, ...fields }));
}

function startOperation(editor: Editor, fields: StatePatch): () => boolean {
  const revision = ++editor.session.current.revision;
  update(editor, fields);
  return () => editor.session.current.revision === revision;
}

function recover(editor: Editor, error: unknown, retry: RecoveryPhase): void {
  const reason = error instanceof DbtYamlDescriptionEditError ? error.reason : 'unknown';
  const [disposition, message] = failurePresentation[reason];
  update(editor, {
    phase: disposition === 'conflict' ? 'conflict' : retry,
    failureMessage: editor.options.copy[message],
  });
}

function syncDescription(
  state: DbtYamlDescriptionEditorState,
  description: string | null
): DbtYamlDescriptionEditorState {
  if (state.phase !== 'editing') return state;
  if (state.baselineDescription === description) return state;
  if (hasDbtYamlDescriptionChanges(state)) return state;
  return createDbtYamlDescriptionEditorState(description);
}

function clearKeys(session: Session): void {
  session.keys.apply.clear();
  session.keys.revert.clear();
}

function idempotencyKey(editor: Editor, mutation: Mutation, target: string): string {
  const session = editor.session.current;
  const keys = session.keys[mutation];
  const key =
    keys.get(target) ??
    createBrowserIdempotencyKey(`dbt-description-${mutation}:${editor.options.resourceUniqueId}`);
  keys.set(target, key);
  return key;
}

async function reviewDescription(editor: Editor): Promise<void> {
  const { port, canvasId, resourceUniqueId, copy } = editor.options;
  const isCurrent = startOperation(editor, {
    phase: 'proposing',
    proposal: null,
    failureMessage: null,
    refreshFailureMessage: null,
  });
  try {
    const proposal = await port.propose({
      canvasId,
      resourceUniqueId,
      nextDescription: normalizeDbtYamlDescriptionDraft(editor.state.draft),
    });
    if (!isCurrent()) return;
    if (proposal.previousDescription !== editor.state.baselineDescription) {
      update(editor, { phase: 'conflict', failureMessage: copy.revisionConflictMessage });
      return;
    }
    update(editor, { phase: 'reviewing', proposal });
  } catch (error) {
    if (isCurrent()) recover(editor, error, 'editing');
  }
}

async function refreshProject(editor: Editor, isCurrent: () => boolean): Promise<void> {
  try {
    await editor.options.onProjectChanged();
  } catch {
    if (isCurrent()) {
      update(editor, { refreshFailureMessage: editor.options.copy.refreshFailedMessage });
    }
  }
}

type DescriptionMutation = Readonly<{
  busyPhase: 'applying' | 'reverting';
  retryPhase: 'reviewing' | 'applied';
  execute: () => Promise<StatePatch>;
}>;

async function executeMutation(editor: Editor, mutation: DescriptionMutation): Promise<void> {
  const isCurrent = startOperation(editor, { phase: mutation.busyPhase, failureMessage: null });
  try {
    const fields = await mutation.execute();
    if (!isCurrent()) return;
    update(editor, fields);
  } catch (error) {
    if (isCurrent()) recover(editor, error, mutation.retryPhase);
    return;
  }
  await refreshProject(editor, isCurrent);
}

function descriptionChange(description: string | null): StatePatch {
  return { baselineDescription: description, draft: description ?? '', proposal: null };
}

async function applyDescription(
  editor: Editor,
  proposal: DbtYamlDescriptionEditProposal
): Promise<StatePatch> {
  const appliedReceipt = await editor.options.port.apply({
    proposal,
    idempotencyKey: idempotencyKey(editor, 'apply', proposal.proposalDigest),
  });
  return { ...descriptionChange(appliedReceipt.nextDescription), phase: 'applied', appliedReceipt };
}

async function revertDescription(
  editor: Editor,
  appliedReceipt: DbtYamlDescriptionAppliedReceipt
): Promise<StatePatch> {
  const receipt = await editor.options.port.revert({
    appliedReceiptId: appliedReceipt.receiptId,
    idempotencyKey: idempotencyKey(editor, 'revert', appliedReceipt.receiptId),
  });
  return {
    ...descriptionChange(receipt.restoredDescription),
    phase: 'reverted',
    appliedReceipt: null,
  };
}

async function reloadLatest(editor: Editor): Promise<void> {
  const isCurrent = startOperation(editor, { phase: 'reloading', failureMessage: null });
  try {
    const description = await editor.options.onReloadLatest();
    if (!isCurrent()) return;
    clearKeys(editor.session.current);
    editor.setState(createDbtYamlDescriptionEditorState(description));
  } catch {
    if (isCurrent()) {
      update(editor, {
        phase: 'conflict',
        failureMessage: editor.options.copy.refreshFailedMessage,
      });
    }
  }
}

function resumeEditing(editor: Editor, fields: StatePatch = {}): void {
  editor.session.current.revision += 1;
  update(editor, { phase: 'editing', proposal: null, failureMessage: null, ...fields });
}

function descriptionEditorCommands(editor: Editor) {
  const { proposal, appliedReceipt } = editor.state;
  return {
    setDraft: (draft: string) =>
      resumeEditing(editor, { draft, appliedReceipt: null, refreshFailureMessage: null }),
    review: () => reviewDescription(editor),
    discardReview: () => resumeEditing(editor),
    async apply() {
      if (proposal == null) return;
      return executeMutation(editor, {
        busyPhase: 'applying',
        retryPhase: 'reviewing',
        execute: () => applyDescription(editor, proposal),
      });
    },
    async revert() {
      if (appliedReceipt == null) return;
      return executeMutation(editor, {
        busyPhase: 'reverting',
        retryPhase: 'applied',
        execute: () => revertDescription(editor, appliedReceipt),
      });
    },
    reloadLatest: () => reloadLatest(editor),
    continueEditing: () => resumeEditing(editor, { appliedReceipt: null }),
  };
}

export function useDbtYamlDescriptionEditor(options: UseDbtYamlDescriptionEditorOptions) {
  const { currentDescription, resourceUniqueId } = options;
  const [state, setState] = useState(() => createDbtYamlDescriptionEditorState(currentDescription));
  const session = useRef<Session>({
    resourceUniqueId,
    revision: 0,
    keys: { apply: new Map(), revert: new Map() },
  });

  useEffect(() => {
    const current = session.current;
    if (current.resourceUniqueId === resourceUniqueId) {
      setState((previous) => syncDescription(previous, currentDescription));
      return;
    }

    current.resourceUniqueId = resourceUniqueId;
    current.revision += 1;
    clearKeys(current);
    setState(createDbtYamlDescriptionEditorState(currentDescription));
  }, [currentDescription, resourceUniqueId]);

  return { state, commands: descriptionEditorCommands({ options, state, setState, session }) };
}
