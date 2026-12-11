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
}>;

export type SqlWorksheetLayoutAction =
  | Readonly<{ type: 'select' | 'close'; id: string }>
  | Readonly<{ type: 'open'; id: 'editor' | SqlWorksheetActivity }>
  | Readonly<{ type: 'recover'; executionId: string }>
  | Readonly<{ type: 'split' | 'join' | 'revokeHistory' }>;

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

export function canSplitSqlWorksheet(layout: SqlWorksheetLayout): boolean {
  return layout.editors.length < 3 && layout.editors.includes(layout.active ?? '');
}

function splitEditors(layout: SqlWorksheetLayout): SqlWorksheetLayout {
  if (!canSplitSqlWorksheet(layout)) return layout;
  const alternate = layout.tabs
    .filter(isWorksheetDocument)
    .find((tab) => !layout.editors.includes(tab.id));
  if (alternate != null) {
    return { ...layout, active: alternate.id, editors: [...layout.editors, alternate.id] };
  }
  const ordinal = layout.nextScratch;
  const scratch = { kind: 'scratch', id: `scratch:${ordinal}`, ordinal } as const;
  return {
    ...layout,
    tabs: [...layout.tabs, scratch],
    active: scratch.id,
    editors: [...layout.editors, scratch.id],
    nextScratch: ordinal + 1,
  };
}

function openExecution(layout: SqlWorksheetLayout, executionId: string): SqlWorksheetLayout {
  const id = `execution:${executionId}`;
  const latest = layout.tabs.filter((tab) => tab.kind === 'recovered').at(-1);
  const ordinal = (latest?.ordinal ?? 0) + 1;
  return openTab(layout, { kind: 'recovered', id, ordinal, executionId });
}

function joinEditors(layout: SqlWorksheetLayout): SqlWorksheetLayout {
  const editors = layout.editors.filter((id) => id === layout.active);
  return editors.length === 0 ? layout : { ...layout, editors };
}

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
      return closeTabs(layout, (tab) => tab.id === action.id);
    case 'revokeHistory':
      return closeTabs(layout, (tab) => tab.kind === 'recovered');
    case 'split':
      return splitEditors(layout);
    case 'join':
      return joinEditors(layout);
  }
}
