/** Retain authored SQL in the authenticated browser tab, outside route lifetimes. */
import type { ISelection } from 'monaco-editor';
import {
  configureSqlWorksheetLayout,
  initialSqlWorksheetLayout,
  type SqlWorksheetLayout,
} from './sqlWorksheetLayout';
import { useAuthorizationStore } from '../../stores/authorizationStore';
import type { SqlWorksheetState } from './sqlWorksheetState';

export type SqlDraftSurface = 'canvas' | 'worksheet' | `sheet:${string}`;
export type SqlWorksheetDraftFields = Pick<
  SqlWorksheetState,
  'sql' | 'connectionId' | 'limit' | 'insertions'
>;
export type DraftAddress = Readonly<{ scopeKey: string; surface: SqlDraftSurface }>;
type DraftReceipt = Readonly<{ fields: SqlWorksheetDraftFields; savedAt: number }>;

type EditorBuffer = { receipt?: DraftReceipt; selection?: ISelection };
type WorksheetSession = { layout: SqlWorksheetLayout; editors: Map<SqlDraftSurface, EditorBuffer> };

const sessions = new Map<string, WorksheetSession>();
const draftFields = ['sql', 'connectionId', 'limit', 'insertions'] as const;

function currentSession(scopeKey: string, principalId: string | null) {
  if (!principalId || principalId !== useAuthorizationStore.getState().principalId)
    return undefined;
  const session = sessions.get(scopeKey) ?? {
    layout: initialSqlWorksheetLayout,
    editors: new Map<SqlDraftSurface, EditorBuffer>(),
  };
  sessions.set(scopeKey, session);
  return session;
}

function writableBuffer({ scopeKey, surface }: DraftAddress, principalId: string | null) {
  const { userPermissions } = useAuthorizationStore.getState();
  if (surface.startsWith('sheet:execution:') && !userPermissions.canViewSqlHistory)
    return undefined;
  const session = currentSession(scopeKey, principalId);
  if (!session) return undefined;
  const buffer: EditorBuffer = session.editors.get(surface) ?? {};
  session.editors.set(surface, buffer);
  return buffer;
}

function sheetIds(layout: SqlWorksheetLayout) {
  return [...layout.tabs, layout.lastClosed].flatMap((tab) =>
    tab?.kind === 'scratch' || tab?.kind === 'recovered' ? [tab.id] : []
  );
}

export function readWorksheetLayout(scopeKey: string) {
  return sessions.get(scopeKey)?.layout ?? initialSqlWorksheetLayout;
}

export function retainWorksheetLayout(
  scopeKey: string,
  principalId: string | null,
  layout: SqlWorksheetLayout
) {
  const session = currentSession(scopeKey, principalId);
  if (!session) return;
  const kept = new Set(sheetIds(layout));
  for (const id of sheetIds(session.layout)) {
    if (!kept.has(id)) session.editors.delete(`sheet:${id}`);
  }
  session.layout = layout;
}

export function readWorksheetSelection({ scopeKey, surface }: DraftAddress) {
  return sessions.get(scopeKey)?.editors.get(surface)?.selection;
}

export function retainWorksheetSelection(
  address: DraftAddress,
  principalId: string | null,
  selection: ISelection
) {
  const buffer = writableBuffer(address, principalId);
  if (buffer) buffer.selection = selection;
}

useAuthorizationStore.subscribe((current, previous) => {
  if (
    current.principalId !== previous.principalId ||
    (previous.userPermissions.canExecuteSql && !current.userPermissions.canExecuteSql)
  ) {
    sessions.clear();
  } else if (
    previous.userPermissions.canViewSqlHistory &&
    !current.userPermissions.canViewSqlHistory
  ) {
    for (const [scopeKey, { layout }] of sessions) {
      retainWorksheetLayout(
        scopeKey,
        current.principalId,
        configureSqlWorksheetLayout(layout, { type: 'revokeHistory' })
      );
    }
  }
});

export function getSqlWorksheetDraft({
  scopeKey,
  surface,
}: DraftAddress): DraftReceipt | undefined {
  return sessions.get(scopeKey)?.editors.get(surface)?.receipt;
}

export function sameDraft(
  previous: SqlWorksheetDraftFields,
  fields: SqlWorksheetDraftFields
): boolean {
  return draftFields.every((field) => previous[field] === fields[field]);
}

export function retainSqlWorksheetDraft(
  address: DraftAddress,
  principalId: string | null,
  { sql, connectionId, limit, insertions }: SqlWorksheetDraftFields
): number | undefined {
  const buffer = writableBuffer(address, principalId);
  if (!buffer) return undefined;
  const fields = { sql, connectionId, limit, insertions };
  const previous = buffer.receipt;
  if (previous && sameDraft(previous.fields, fields)) return previous.savedAt;
  const savedAt = Date.now();
  buffer.receipt = { fields, savedAt };
  return savedAt;
}
