/** Read the protected receipt for a tab, then give it an independent editor session. */
import { queryKeys } from '../../queries/queryKeys';
import { useQuery } from '@tanstack/react-query';
import type { WorkspaceSqlExecution } from '@dvt/contracts';
import { Button } from '../../components/ui/button';
import type { WorkspaceScope } from '../../ports/sessionContext';
import { useSqlWorksheetPort } from '../../services/AppServicesContext';
import { useWorksheetChanges } from './WorksheetCloseGuard';
import { SqlWorksheetEditorPane } from './SqlWorksheetEditorPane';
import type { SqlWorksheetCopy } from './sqlWorksheetCopy';
import { useWorkspaceSqlWorksheet } from './useWorkspaceSqlWorksheet';
import styles from './SqlWorksheet.module.css';

type ExecutionEditorProps = Readonly<{ scope: WorkspaceScope; scopeKey: string; visible: boolean }>;

function ExecutionEditor({
  execution,
  ...props
}: ExecutionEditorProps & Readonly<{ execution: WorkspaceSqlExecution }>): JSX.Element {
  const id = `execution:${execution.executionId}`;
  const workspace = useWorkspaceSqlWorksheet(props.scopeKey, {
    readsHistory: false,
    initialExecution: execution,
    surface: `sheet:${id}`,
  });
  useWorksheetChanges(id, workspace.worksheet.state.sql !== execution.sql);
  return <SqlWorksheetEditorPane {...props} workspace={workspace} documentId={id} />;
}

export function SqlWorksheetRecoveredEditor({
  executionId,
  principalId,
  copy,
  ...props
}: ExecutionEditorProps &
  Readonly<{
    executionId: string;
    principalId: string;
    copy: SqlWorksheetCopy;
  }>): JSX.Element {
  const port = useSqlWorksheetPort();
  const query = useQuery({
    queryKey: queryKeys.workspace.executionTab({
      principalId,
      scopeKey: props.scopeKey,
      executionId,
    }),
    queryFn: async ({ signal }) => {
      const { execution } = await port.getExecution(executionId, signal);
      if (execution.executionId !== executionId) throw new Error('Unexpected SQL execution.');
      return execution;
    },
    retry: false,
    staleTime: Infinity,
    gcTime: 0,
  });
  if (query.isSuccess) return <ExecutionEditor {...props} execution={query.data} />;
  if (query.isError) {
    return (
      <p className={styles.error} role="alert">
        {copy.executionReadError}
        <Button
          className={styles.retry}
          variant="ghost"
          size="sm"
          onClick={() => void query.refetch()}
        >
          {copy.retry}
        </Button>
      </p>
    );
  }
  return (
    <p className={styles.message} role="status">
      {copy.loading}
    </p>
  );
}
