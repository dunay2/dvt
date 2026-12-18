/** Own tab membership, focus and side-by-side placement for one worksheet session. */
export type SqlWorksheetActivity = 'history' | 'metrics';
export type SqlWorksheetDocument =
  | Readonly<{ kind: 'primary'; id: 'editor' }>
  | Readonly<{ kind: 'recovered'; id: string; executionId: string; ordinal: number }>
  | Readonly<{ kind: 'scratch'; id: string; ordinal: number }>;
export type SqlWorksheetTab =
  SqlWorksheetDocument | Readonly<{ kind: 'activity'; id: SqlWorksheetActivity }>;

export type SqlWorksheetLayout = Readonly<{
  tabs: readonly SqlWorksheetTab[];
  active: string | null;
  editors: readonly string[];
  nextScratch: number;
  lastClosed?: SqlWorksheetDocument;
}>;

export type SqlWorksheetLayoutAction =
  | Readonly<{ type: 'select' | 'close'; id: string }>
  | Readonly<{ type: 'open'; id: 'editor' | SqlWorksheetActivity }>
  | Readonly<{ type: 'recover'; executionId: string }>
  | Readonly<{ type: keyof typeof layoutActions }>;

const utilityTabs = {
  editor: { kind: 'primary', id: 'editor' },
  history: { kind: 'activity', id: 'history' },
  metrics: { kind: 'activity', id: 'metrics' },
} as const satisfies Record<'editor' | SqlWorksheetActivity, SqlWorksheetTab>;
const primaryTab = utilityTabs.editor;
export const initialSqlWorksheetLayout: SqlWorksheetLayout = {
  tabs: [primaryTab],
  active: primaryTab.id,
  editors: [primaryTab.id],
  nextScratch: 1,
};

export function isWorksheetDocument(tab: SqlWorksheetTab): tab is SqlWorksheetDocument {
  return tab.kind !== 'activity';
}

function selectTab(layout: SqlWorksheetLayout, id: string): SqlWorksheetLayout {
  const tab = layout.tabs.find((item) => item.id === id);
  if (tab == null || layout.active === id) return layout;
  if (tab.kind === 'activity' || layout.editors.includes(id)) return { ...layout, active: id };
  if (layout.editors.length < 2) return { ...layout, active: id, editors: [id] };
  const column = Math.max(0, layout.editors.indexOf(layout.active ?? ''));
  const editors = layout.editors.map((editor, index) => (index === column ? id : editor));
  return { ...layout, active: id, editors };
}

function openTab(layout: SqlWorksheetLayout, tab: SqlWorksheetTab): SqlWorksheetLayout {
  if (layout.tabs.some((item) => item.id === tab.id)) return selectTab(layout, tab.id);
  return selectTab({ ...layout, tabs: [...layout.tabs, tab] }, tab.id);
}

function closeTabs(
  layout: SqlWorksheetLayout,
  shouldClose: (tab: SqlWorksheetTab) => boolean
): SqlWorksheetLayout {
  const tabs = layout.tabs.filter((tab) => !shouldClose(tab));
  if (tabs.length === layout.tabs.length) return layout;
  const openIds = new Set(tabs.map((tab) => tab.id));
  const editors = layout.editors.filter((id) => openIds.has(id));
  const preferred = tabs.find(isWorksheetDocument)?.id;
  const fallback = editors[0] ?? preferred ?? tabs.at(-1)?.id ?? null;
  const active = layout.active != null && openIds.has(layout.active) ? layout.active : fallback;
  return { ...layout, tabs, active, editors: editors.length || !preferred ? editors : [preferred] };
}

export function hasActiveSqlWorksheetEditor({ editors, active }: SqlWorksheetLayout): boolean {
  return active != null && editors.includes(active);
}

export function canSplitSqlWorksheet(layout: SqlWorksheetLayout): boolean {
  return layout.editors.length < 3 && hasActiveSqlWorksheetEditor(layout);
}

export function canJoinSqlWorksheet(layout: SqlWorksheetLayout): boolean {
  return layout.editors.length > 1 && hasActiveSqlWorksheetEditor(layout);
}

function splitEditors(layout: SqlWorksheetLayout): SqlWorksheetLayout {
  if (!canSplitSqlWorksheet(layout)) return layout;
  const alternate = layout.tabs
    .filter(isWorksheetDocument)
    .find((tab) => !layout.editors.includes(tab.id));
  if (alternate != null) {
    return { ...layout, active: alternate.id, editors: [...layout.editors, alternate.id] };
  }
  return addSheet(layout, true);
}

function addSheet(layout: SqlWorksheetLayout, split: boolean): SqlWorksheetLayout {
  const ordinal = layout.nextScratch;
  const scratch = { kind: 'scratch', id: `scratch:${ordinal}`, ordinal } as const;
  return {
    ...layout,
    tabs: [...layout.tabs, scratch],
    active: scratch.id,
    editors: split ? [...layout.editors, scratch.id] : [scratch.id],
    nextScratch: ordinal + 1,
  };
}

function closeSheet(layout: SqlWorksheetLayout, id: string) {
  const closed = layout.tabs.find((tab) => tab.id === id);
  const next = closeTabs(layout, (tab) => tab.id === id);
  if (closed?.kind !== 'scratch' && closed?.kind !== 'recovered') return next;
  return { ...next, lastClosed: closed };
}

function revokeRecovered(layout: SqlWorksheetLayout) {
  const next = closeTabs(layout, (tab) => tab.kind === 'recovered');
  if (next.lastClosed?.kind !== 'recovered') return next;
  const { lastClosed, ...rest } = next;
  return rest;
}

function reopenSheet(layout: SqlWorksheetLayout) {
  const { lastClosed, ...rest } = layout;
  return lastClosed ? openTab(rest, lastClosed) : layout;
}

function openExecution(layout: SqlWorksheetLayout, executionId: string): SqlWorksheetLayout {
  const id = `execution:${executionId}`;
  if (layout.lastClosed?.id === id) return reopenSheet(layout);
  const latest = layout.tabs.filter((tab) => tab.kind === 'recovered').at(-1);
  const parked = layout.lastClosed;
  const ordinal =
    Math.max(latest?.ordinal ?? 0, parked?.kind === 'recovered' ? parked.ordinal : 0) + 1;
  return openTab(layout, { kind: 'recovered', id, ordinal, executionId });
}

function joinEditors(layout: SqlWorksheetLayout): SqlWorksheetLayout {
  if (!canJoinSqlWorksheet(layout)) return layout;
  return { ...layout, editors: layout.editors.filter((id) => id === layout.active) };
}

const layoutActions = {
  newSheet: (layout: SqlWorksheetLayout) => addSheet(layout, false),
  reopen: reopenSheet,
  revokeHistory: revokeRecovered,
  split: splitEditors,
  join: joinEditors,
};

export function configureSqlWorksheetLayout(
  layout: SqlWorksheetLayout,
  action: SqlWorksheetLayoutAction
): SqlWorksheetLayout {
  switch (action.type) {
    case 'select':
      return selectTab(layout, action.id);
    case 'open':
      return openTab(layout, utilityTabs[action.id]);
    case 'recover':
      return openExecution(layout, action.executionId);
    case 'close':
      return closeSheet(layout, action.id);
    default:
      return layoutActions[action.type](layout);
  }
}
