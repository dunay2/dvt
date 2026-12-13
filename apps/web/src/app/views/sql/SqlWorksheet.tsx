/** Compose the scoped worksheet, retaining its editor while activity uses the center surface. */
import { useContext, useLayoutEffect } from 'react';
import { DocumentForeground } from '../../components/shell/workbenchContext';
import { getSqlWorksheetDraft, sameDraft } from './sqlWorksheetDraftStore';
import { Tabs, TabsContent } from '../../components/ui/tabs';
import type { WorkspaceScope } from '../../ports/sessionContext';
import { WorksheetCloseGuard } from './WorksheetCloseGuard';
import { SqlWorksheetDocuments } from './SqlWorksheetDocuments';
import { SqlWorksheetActivityPanel } from './SqlWorksheetOutputPanel';
import { SqlWorksheetTabs, useSqlWorksheetTabs } from './SqlWorksheetTabs';
import { useWorkspaceSqlWorksheet } from './useWorkspaceSqlWorksheet';
import { useAuthorizationStore } from '../../stores/authorizationStore';
import styles from './SqlWorksheet.module.css';

type Props = Readonly<{ scope: WorkspaceScope; scopeKey: string }>;

export function SqlWorksheet(props: Props): JSX.Element {
  const principalId = useAuthorizationStore((state) => state.principalId);
  const canView = useAuthorizationStore((state) => state.userPermissions.canViewSqlHistory);
  const tabs = useSqlWorksheetTabs(
    props.scopeKey,
    principalId,
    principalId != null && canView === true
  );
  const { layout, dispatch } = tabs;
  const active = layout.tabs.find((tab) => tab.id === layout.active);
  const activity = active?.kind === 'activity' ? active.id : null;
  const workspace = useWorkspaceSqlWorksheet(props.scopeKey, {
    readsHistory: activity != null,
  });
  const { worksheet, copy, locale } = workspace;
  const foreground = useContext(DocumentForeground);
  useLayoutEffect(() => {
    if (!foreground) return;
    const draft = getSqlWorksheetDraft({ scopeKey: props.scopeKey, surface: 'worksheet' })?.fields;
    if (!draft || sameDraft(draft, worksheet.state)) return;
    worksheet.acceptDraft(draft);
    dispatch({ type: 'open', id: 'editor' });
  }, [foreground, props.scopeKey, worksheet, dispatch]);
  return (
    <Tabs
      value={layout.active ?? ''}
      onValueChange={(id) => dispatch({ type: 'select', id })}
      className={styles.root}
      data-slot="sql-worksheet"
    >
      <WorksheetCloseGuard>
        <SqlWorksheetTabs tabs={tabs} copy={copy} />
        <SqlWorksheetDocuments
          {...props}
          layout={layout}
          workspace={workspace}
          show={activity == null}
          onSelect={(id) => dispatch({ type: 'select', id })}
        />
      </WorksheetCloseGuard>
      {activity != null && (
        <TabsContent key={activity} value={activity} className={styles.tabPanel}>
          <SqlWorksheetActivityPanel
            panel={activity}
            state={worksheet.state}
            history={worksheet.history}
            canViewHistory={worksheet.canViewHistory}
            onRestore={tabs.openExecution}
            copy={copy}
            locale={locale}
          />
        </TabsContent>
      )}
    </Tabs>
  );
}
