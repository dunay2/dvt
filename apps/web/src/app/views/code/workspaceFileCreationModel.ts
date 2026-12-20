/**
 * Owned concern: model create-only file publication and its recoverable presentation states.
 * @decision A published file can retry observation, never repeat its accepted write.
 * @consequence Scope-safe controllers cannot turn a refresh failure into an overwrite.
 */
/** Client acquisition budget; server storage limits remain independently authoritative. */
export const MAX_FILE_CREATION_IMPORT_BYTES = 1_000_000;
export type FileCreationDraftError =
  'invalidPath' | 'conflict' | 'forbidden' | 'unavailable' | 'invalidText' | 'importTooLarge';
export type FileCreationError = FileCreationDraftError | 'refreshFailed' | 'receiptMismatch';
export type FileCreationDraft = Readonly<{ path: string; content: string }>;
export type FileCreationState =
  | { kind: 'closed' }
  | { kind: 'reading'; draft: FileCreationDraft }
  | { kind: 'editing'; draft: FileCreationDraft; error?: FileCreationDraftError }
  | { kind: 'saving'; draft: FileCreationDraft }
  | { kind: 'published'; draft: FileCreationDraft; path: string; error?: 'refreshFailed' }
  | { kind: 'unconfirmed'; draft: FileCreationDraft; error: 'receiptMismatch' };
type FileCreationEvent =
  | { type: 'begin'; draft: FileCreationDraft }
  | { type: 'read'; draft: FileCreationDraft }
  | { type: 'decoded'; content: string }
  | { type: 'edit'; field: keyof FileCreationDraft; value: string }
  | { type: 'save' }
  | { type: 'reject'; error: FileCreationDraftError }
  | { type: 'publish'; path: string }
  | { type: 'unconfirmed' }
  | { type: 'refreshFailed' }
  | { type: 'refresh' }
  | { type: 'observed' }
  | { type: 'close' };

type Session<K extends FileCreationState['kind']> = Extract<FileCreationState, { kind: K }>;

function beginSession(state: Session<'closed'>, event: FileCreationEvent): FileCreationState {
  if (event.type === 'begin') return { kind: 'editing', draft: event.draft };
  if (event.type === 'read') return { kind: 'reading', draft: event.draft };
  return state;
}

function editDraft(state: Session<'editing'>, event: FileCreationEvent): FileCreationState {
  if (event.type === 'save') return { kind: 'saving', draft: state.draft };
  if (event.type !== 'edit') return state;
  const needsContent = state.error === 'invalidText' || state.error === 'importTooLarge';
  return {
    kind: 'editing',
    draft: { ...state.draft, [event.field]: event.value },
    error: needsContent && event.field !== 'content' ? state.error : undefined,
  };
}

function acceptReceipt(state: Session<'saving'>, event: FileCreationEvent): FileCreationState {
  if (event.type === 'publish') return { kind: 'published', draft: state.draft, path: event.path };
  if (event.type === 'unconfirmed')
    return { kind: 'unconfirmed', draft: state.draft, error: 'receiptMismatch' };
  return state;
}

function observeFile(state: Session<'published'>, event: FileCreationEvent): FileCreationState {
  switch (event.type) {
    case 'refreshFailed':
      return { ...state, error: 'refreshFailed' };
    case 'refresh':
      return { ...state, error: undefined };
    case 'observed':
      return { kind: 'closed' };
    case 'close':
      return state.error ? { kind: 'closed' } : state;
    default:
      return state;
  }
}

export function transitionFileCreation(
  state: FileCreationState,
  event: FileCreationEvent
): FileCreationState {
  if (state.kind === 'published') return observeFile(state, event);
  if (event.type === 'close') return state.kind === 'saving' ? state : { kind: 'closed' };
  if (state.kind === 'closed') return beginSession(state, event);
  if (state.kind === 'unconfirmed') return state;
  return transitionDraft(state, event);
}

function transitionDraft(
  state: Session<'editing' | 'saving' | 'reading'>,
  event: FileCreationEvent
): FileCreationState {
  if (event.type === 'reject') return { kind: 'editing', draft: state.draft, error: event.error };
  if (state.kind === 'saving') return acceptReceipt(state, event);
  if (state.kind === 'editing') return editDraft(state, event);
  if (event.type === 'decoded')
    return { kind: 'editing', draft: { ...state.draft, content: event.content } };
  return state;
}
