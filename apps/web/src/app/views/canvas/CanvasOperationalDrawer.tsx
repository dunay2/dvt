import { useOperationalDrawerContributionStore } from '../../components/shell/operationalDrawerContributionStore';
import type { OperationalDrawerTab } from '../../components/shell/operationalDrawerContributionStore';
import type { WorkspaceScope } from '../../ports/sessionContext';
import { useOptionalSqlWorksheetPort } from '../../services/AppServicesContext';
import { useAuthorizationStore } from '../../stores/authorizationStore';
import { useUiLayoutStore } from '../../stores/uiLayoutStore';
import { SqlWorksheetDrawerConsole, SqlWorksheetDrawerOutput } from '../sql/SqlWorksheetDrawer';
import { getSqlWorksheetScopeKey } from '../sql/sqlWorksheet.types';
import { useWorkspaceSqlWorksheet } from '../sql/useWorkspaceSqlWorksheet';
import {
  CanvasOperationalDrawerContributionRegistrar,
  type CanvasOperationalDrawerContributionRegistrarProps,
} from './CanvasOperationalDrawerContributionRegistrar';

type Props = Omit<CanvasOperationalDrawerContributionRegistrarProps, 'sqlTabs'> &
  Readonly<{ projectRoot?: string }>;

function useCanvasSqlDrawerTabs(
  scope: WorkspaceScope,
  scopeKey: string,
  props: Props
): readonly OperationalDrawerTab[] {
  const drawerOpen = useUiLayoutStore((state) => state.bottomDrawerVisible && !state.focusMode);
  const activeTab = useOperationalDrawerContributionStore((state) => state.activeTab);
  const selectTab = useOperationalDrawerContributionStore(
    (state) => state.selectOperationalDrawerTab
  );
  const historySelected = activeTab === 'sql:history' || activeTab === 'sql:metrics';
  const session = useWorkspaceSqlWorksheet(scopeKey, {
    readsHistory: drawerOpen && historySelected,
    readsConnections: drawerOpen && activeTab === 'sql',
  });
  const { worksheet, copy, locale } = session;
  const run = (): void => {
    if (!worksheet.canRun || worksheet.state.pending != null) return;
    selectTab('sql:results');
    void worksheet.execute();
  };
  const restore = (id: string): void => {
    selectTab('sql');
    void worksheet.restore(id);
  };
  const output = {
    state: worksheet.state,
    history: worksheet.history,
    canViewHistory: worksheet.canViewHistory,
    onRestore: restore,
    copy,
    locale,
  };
  return [
    {
      id: 'sql',
      label: 'SQL',
      count: null,
      retainOnHide: true,
      content: (
        <SqlWorksheetDrawerConsole
          key={scopeKey}
          {...session}
          scope={scope}
          scopeKey={scopeKey}
          catalogue={{
            canvasId: props.panels.activeCanvasId,
            nodes: props.panels.inspectorGraphNodes,
            projectRoot: props.projectRoot,
          }}
          onRun={run}
        />
      ),
    },
    ...(['results', 'history', 'metrics'] as const).map((panel): OperationalDrawerTab => ({
      id: `sql:${panel}`,
      label: panel === 'history' ? copy.historyTab : copy[panel],
      count: null,
      content: <SqlWorksheetDrawerOutput key={scopeKey} {...output} panel={panel} />,
    })),
  ];
}

function CanvasOperationalDrawerWithSql({
  scope,
  scopeKey,
  ...props
}: Props & Readonly<{ scope: WorkspaceScope; scopeKey: string }>): JSX.Element {
  const sqlTabs = useCanvasSqlDrawerTabs(scope, scopeKey, props);
  return <CanvasOperationalDrawerContributionRegistrar {...props} sqlTabs={sqlTabs} />;
}

export function CanvasOperationalDrawer(props: Props): JSX.Element {
  const port = useOptionalSqlWorksheetPort();
  const canUseSql = useAuthorizationStore((state) =>
    Boolean(state.userPermissions.canExecuteSql || state.userPermissions.canViewSqlHistory)
  );
  const scope =
    canUseSql && port != null ? props.panels.inspectorAuthoring.workspaceScope : undefined;
  if (scope == null) return <CanvasOperationalDrawerContributionRegistrar {...props} />;
  const scopeKey = getSqlWorksheetScopeKey(scope);
  return (
    <CanvasOperationalDrawerWithSql key={scopeKey} scope={scope} scopeKey={scopeKey} {...props} />
  );
}
