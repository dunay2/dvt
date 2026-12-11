/** Compose the scoped worksheet, retaining its editor while activity uses the center surface. */
import { Tabs, TabsContent } from '../../components/ui/tabs';
import type { WorkspaceScope } from '../../ports/sessionContext';
import { SqlWorksheetEditorPane } from './SqlWorksheetEditorPane';
import { SqlWorksheetActivityPanel } from './SqlWorksheetOutputPanel';
import { SqlWorksheetRecoveredEditor } from './SqlWorksheetRecoveredEditor';
import { SqlWorksheetTabs, useSqlWorksheetTabs } from './SqlWorksheetTabs';
import { useWorkspaceSqlWorksheet } from './useWorkspaceSqlWorksheet';
import { useAuthorizationStore } from '../../stores/authorizationStore';
import styles from './SqlWorksheet.module.css';

type Props = Readonly<{ scope: WorkspaceScope; scopeKey: string }>;
const activityTabs = ['history', 'metrics'] as const;

export function SqlWorksheet(props: Props): JSX.Element {
  const principalId = useAuthorizationStore((state) => state.principalId);
  const canView = useAuthorizationStore((state) => state.userPermissions.canViewSqlHistory);
  const tabs = useSqlWorksheetTabs(principalId != null && canView === true);
  const { active } = tabs;
  const workspace = useWorkspaceSqlWorksheet(props.scopeKey, {
    readsHistory: active === 'history' || active === 'metrics',
  });
  const { worksheet, copy, locale } = workspace;
  return (
    <Tabs
      value={active}
      onValueChange={tabs.select}
      className={styles.root}
      data-slot="sql-worksheet"
    >
      <SqlWorksheetTabs tabs={tabs} copy={copy} />
      <TabsContent
        value="editor"
        forceMount
        hidden={active !== 'editor'}
        className={styles.tabPanel}
      >
        <SqlWorksheetEditorPane {...props} workspace={workspace} visible={active === 'editor'} />
      </TabsContent>
      {activityTabs.map((panel) => (
        <TabsContent key={panel} value={panel} className={styles.tabPanel}>
          <SqlWorksheetActivityPanel
            panel={panel}
            state={worksheet.state}
            history={worksheet.history}
            canViewHistory={worksheet.canViewHistory}
            onRestore={tabs.openExecution}
            copy={copy}
            locale={locale}
          />
        </TabsContent>
      ))}
      {principalId == null
        ? null
        : tabs.visibleTabs.map(({ id, executionId }) => (
            <TabsContent
              key={id}
              value={id}
              forceMount
              hidden={active !== id}
              className={styles.tabPanel}
            >
              <SqlWorksheetRecoveredEditor
                {...props}
                executionId={executionId}
                principalId={principalId}
                visible={active === id}
                copy={copy}
              />
            </TabsContent>
          ))}
    </Tabs>
  );
}
