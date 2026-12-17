/** Confirm the physical change for one persisted source, preserving the original intent on retry. */
import { useLayoutEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '../../../components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '../../../components/ui/dialog';
import {
  useSessionContext,
  useWarehouseSourceImportPort,
} from '../../../services/AppServicesContext';
import { useWarehouseConnectionsQuery } from '../../../queries/warehouseConnectionQueries';
import { useWarehouseCatalogue } from '../../../queries/useWarehouseCatalogue';
import type {
  RebindWarehouseSource,
  SourceRebindCommand,
  SourceRebindOutcome,
} from '../../../ports/warehouseSourceRebind';
import type { BindingCopy } from './sourceBindingCopy';
import type { BindingTarget } from './sourceBindingIndex';
import { BindingImpact, bindingImpact } from './BindingImpact';
import { BindingSelectors } from './BindingSelectors';

type Props = Readonly<{
  copy: BindingCopy;
  target: BindingTarget;
  revision: string;
  rebind: RebindWarehouseSource;
  accept: (revision: string) => Promise<void>;
  close: () => void;
}>;

type Intent = SourceRebindCommand['body'];
function useBindingSubmit({ rebind, accept, copy, revision, target, close }: Props) {
  const session = useSessionContext();
  const [scope] = useState(() => session.getWorkspaceScopeSnapshot());
  const active = useRef(false);
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Exclude<SourceRebindOutcome['kind'], 'saved'> | null>(null);
  const [retry, setRetry] = useState<Intent | null>(null);
  useLayoutEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  const current = () => active.current && session.getWorkspaceScopeSnapshot() === scope;

  async function complete(next: string) {
    close();
    try {
      await accept(next);
      if (session.getWorkspaceScopeSnapshot() === scope) toast.success(copy.saved);
    } catch {
      if (session.getWorkspaceScopeSnapshot() === scope) toast.error(copy.refresh);
    }
  }
  async function submit(body: Intent) {
    if (pending.current || !current()) return;
    pending.current = true;
    setBusy(true);
    setError(null);
    const outcome = await rebind({
      nodeId: target.nodeId,
      scope,
      expectedRevision: revision,
      body,
    }).catch((): SourceRebindOutcome => ({ kind: 'unknown' }));
    if (!current()) return;
    if (outcome.kind === 'saved') {
      await complete(outcome.receipt.draftRevision);
      return;
    }
    setError(outcome.kind);
    setRetry(outcome.kind === 'unknown' ? body : null);
    pending.current = false;
    setBusy(false);
  }
  return {
    busy,
    error,
    retry,
    scope,
    submit,
    locked: busy || !!retry,
    dismiss: (open: boolean) => {
      if (!open && !pending.current) close();
    },
  };
}

function useTargetChoice(command: ReturnType<typeof useBindingSubmit>, target: BindingTarget) {
  const connections = useWarehouseConnectionsQuery(useWarehouseSourceImportPort());
  const [connectionId, setConnection] = useState('');
  const [objectId, setObject] = useState('');
  const connection = connections.data?.find((item) => item.id === connectionId) ?? null;
  const catalogue = useWarehouseCatalogue(command.scope, connection, true);
  const selected = catalogue.objectItems.find(
    (item) => item.objectId === objectId && item.locator.kind === 'relation'
  );
  const impact = selected ? bindingImpact(target.columns, selected.columns) : null;
  const changed = connectionId !== target.connectionId || objectId !== target.sourceObjectId;
  const allowed =
    command.retry !== null || (!!connection && changed && impact?.compatible === true);
  return {
    connections,
    connectionId,
    objectId,
    catalogue,
    impact,
    allowed,
    setConnection,
    setObject,
  };
}

export function SourceBindingDialog(props: Props) {
  const { copy, target, close } = props;
  const command = useBindingSubmit(props);
  const {
    connections,
    connectionId,
    objectId,
    catalogue,
    impact,
    allowed,
    setConnection,
    setObject,
  } = useTargetChoice(command, target);
  const confirm = () =>
    void command.submit(
      command.retry ?? {
        schemaVersion: 'source-rebind-request.v1',
        connectionId,
        sourceObjectId: objectId,
        idempotencyKey: crypto.randomUUID(),
      }
    );
  return (
    <Dialog open onOpenChange={command.dismiss}>
      <DialogContent closeLabel={copy.cancel} data-slot="source-rebind">
        <DialogTitle>
          {copy.title} · {target.name}
        </DialogTitle>
        <DialogDescription>{copy.effect}</DialogDescription>
        <fieldset disabled={command.locked} className="grid min-w-0 gap-3">
          <BindingSelectors
            copy={copy}
            connections={connections}
            catalogue={catalogue}
            connectionId={connectionId}
            objectId={objectId}
            chooseConnection={(id) => {
              setConnection(id);
              setObject('');
            }}
            chooseObject={setObject}
          />
        </fieldset>
        {impact && <BindingImpact {...{ impact, copy }} consumers={target.consumers} />}
        {command.error && (
          <p role="alert" className="text-sm text-(--status-danger)">
            {copy[command.error]}
          </p>
        )}
        <DialogFooter>
          <Button variant="ghost" disabled={command.busy} onClick={close}>
            {copy.cancel}
          </Button>
          <Button disabled={command.busy || !allowed} onClick={confirm}>
            {confirmLabel(copy, command)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function confirmLabel(copy: BindingCopy, command: ReturnType<typeof useBindingSubmit>) {
  if (command.busy) return copy.applying;
  return command.retry ? copy.retry : copy.confirm;
}
