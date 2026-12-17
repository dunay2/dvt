import { useImperativeHandle, useState, type Ref } from 'react';
import { Plug, SlidersHorizontal } from 'lucide-react';
import {
  ConnectionDiscardPrompt,
  useConnectionDiscardPrompt,
} from '../../components/sourceImportWizard/ConnectionDiscardPrompt';
import { WarehouseConnectionControls } from '../../components/sourceImportWizard/WarehouseConnectionControls';
import { connectionEditStatus } from '../../components/sourceImportWizard/connectionEditStatus';
import { useSourceImportLocalization } from '../../components/sourceImportWizard/copy';
import {
  useWarehouseConnectionEditor,
  type WarehouseConnectionEditor,
} from '../../components/sourceImportWizard/useWarehouseConnectionEditor';
import { Button } from '../../components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '../../components/ui/dialog';
import { useWarehouseSourceImportPort } from '../../services/AppServicesContext';
import styles from './SqlWorksheet.module.css';

const sourceImportOptions = [] as const;
const manageConnections = { intent: 'manage-connections' } as const;
const addConnection = { ...manageConnections, createOnOpen: true } as const;

function ConnectionDialog({
  controller,
  editing,
  onClose,
}: Readonly<{
  controller: WarehouseConnectionEditor;
  editing: boolean;
  onClose: () => void;
}>): JSX.Element {
  const { copy } = useSourceImportLocalization();
  return (
    <DialogContent className={styles.connectionDialog} closeLabel={copy.management.closeAction}>
      <DialogHeader>
        <DialogTitle>{copy.management.title}</DialogTitle>
        <DialogDescription className="sr-only">{copy.management.description}</DialogDescription>
      </DialogHeader>
      <WarehouseConnectionControls controller={controller} />
      {editing ? null : (
        <DialogFooter>
          <Button size="sm" onClick={onClose}>
            {copy.footer.doneAction}
          </Button>
        </DialogFooter>
      )}
    </DialogContent>
  );
}

function useSqlConnectionManager(hasPostgres: boolean, onConnectionCreated: (id: string) => void) {
  const [mode, setMode] = useState<'create' | 'manage' | null>(null);
  const close = () => setMode(null);
  const warehouseSourceImport = useWarehouseSourceImportPort();
  const { controller } = useWarehouseConnectionEditor({
    open: mode != null,
    entry: mode === 'create' ? addConnection : manageConnections,
    sourceImportOptions,
    warehouseSourceImport,
    onConnectionCreated: (connection) => {
      if (connection.type === 'postgres') onConnectionCreated(connection.id);
      if (mode === 'create') close();
    },
  });
  const editor = connectionEditStatus(controller);
  const discardPrompt = useConnectionDiscardPrompt();
  const requestClose = () => {
    if (!editor.busy) discardPrompt.request(close, editor.dirtyCreate || editor.dirtyRename);
  };
  return {
    open: mode != null,
    controller,
    editing: editor.editing,
    discardPrompt,
    requestClose,
    onOpenChange(open: boolean) {
      if (open) setMode(hasPostgres ? 'manage' : 'create');
      else requestClose();
    },
  };
}

export function SqlWorksheetConnectionAction({
  addLabel,
  hasPostgres,
  onConnectionCreated,
  openManager,
}: Readonly<{
  openManager?: Ref<() => void>;
  addLabel: string;
  hasPostgres: boolean;
  onConnectionCreated: (id: string) => void;
}>): JSX.Element {
  const { copy } = useSourceImportLocalization();
  const manager = useSqlConnectionManager(hasPostgres, onConnectionCreated);
  useImperativeHandle(openManager, () => () => manager.onOpenChange(true));
  const label = hasPostgres ? copy.management.title : addLabel;
  const Icon = hasPostgres ? SlidersHorizontal : Plug;
  const { discard, cancel } = manager.discardPrompt;
  return (
    <>
      <Dialog open={manager.open} onOpenChange={manager.onOpenChange}>
        <DialogTrigger asChild>
          <Button
            size="sm"
            variant={hasPostgres ? 'ghost' : 'outline'}
            aria-label={label}
            title={label}
          >
            <Icon aria-hidden="true" />
            {hasPostgres ? null : label}
          </Button>
        </DialogTrigger>
        <ConnectionDialog
          controller={manager.controller}
          editing={manager.editing}
          onClose={manager.requestClose}
        />
      </Dialog>
      {discard && <ConnectionDiscardPrompt discard={discard} cancel={cancel} />}
    </>
  );
}
