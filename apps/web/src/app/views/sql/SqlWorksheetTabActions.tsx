/** Present a single set of SQL commands as direct controls or a compact menu. */
import { useContext } from 'react';
import { WorkbenchActivation } from '../../components/shell/workbenchContext';
import {
  Ellipsis,
  Undo2,
  ChartNoAxesColumn,
  CodeXml,
  Columns2,
  History,
  PanelTop,
  type LucideIcon,
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '../../components/ui/dropdown-menu';
import { Button } from '../../components/ui/button';
import type { SqlWorksheetCopy } from './sqlWorksheetCopy';
import {
  canJoinSqlWorksheet,
  canSplitSqlWorksheet,
  type SqlWorksheetLayout,
  type SqlWorksheetLayoutAction,
} from './sqlWorksheetLayout';
import type { WorksheetTabs } from './useSqlWorksheetTabs';
import styles from './SqlWorksheet.module.css';
import outputStyles from './SqlWorksheetOutput.module.css';

export type WorksheetTabProps = Readonly<{ tabs: WorksheetTabs; copy: SqlWorksheetCopy }>;

type Tool = Readonly<{
  icon: LucideIcon;
  label: string;
  action: SqlWorksheetLayoutAction;
  disabled?: boolean;
}>;

function editorTools(layout: SqlWorksheetLayout, copy: SqlWorksheetCopy): readonly Tool[] {
  return [
    {
      icon: Undo2,
      label: copy.reopenSheet,
      action: { type: 'reopen' },
      disabled: !layout.lastClosed,
    },
    { icon: CodeXml, label: copy.openEditor, action: { type: 'open', id: 'editor' } },
    {
      icon: Columns2,
      label: copy.splitEditor,
      action: { type: 'split' },
      disabled: !canSplitSqlWorksheet(layout),
    },
    {
      icon: PanelTop,
      label: copy.singleEditor,
      action: { type: 'join' },
      disabled: !canJoinSqlWorksheet(layout),
    },
  ];
}

export function SqlWorksheetTabActions({ tabs, copy }: WorksheetTabProps): JSX.Element {
  const { dispatch, layout } = tabs;
  const activate = useContext(WorkbenchActivation);
  const editorActions = editorTools(layout, copy);
  const activities: readonly Tool[] = [
    { icon: History, label: copy.historyTab, action: { type: 'open', id: 'history' } },
    { icon: ChartNoAxesColumn, label: copy.metrics, action: { type: 'open', id: 'metrics' } },
  ];
  const run = (action: SqlWorksheetLayoutAction) => activate('sql', () => dispatch(action));
  const button = ({ icon: Icon, label, action, disabled }: Tool): JSX.Element => (
    <Button
      key={label}
      type="button"
      size="icon"
      variant="ghost"
      className={outputStyles.iconControl}
      aria-label={label}
      title={label}
      onClick={() => run(action)}
      disabled={disabled}
    >
      <Icon aria-hidden="true" />
    </Button>
  );
  return (
    <>
      <div className={styles.tabActions}>{editorActions.map(button)}</div>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className={styles.compactActions}
            aria-label={copy.toolbar}
            title={copy.toolbar}
          >
            <Ellipsis aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" aria-label={copy.toolbar}>
          {editorActions.map(({ icon: Icon, label, action, disabled }) => (
            <DropdownMenuItem key={label} onSelect={() => run(action)} disabled={disabled}>
              <Icon aria-hidden="true" />
              {label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      {activities.map(button)}
    </>
  );
}
