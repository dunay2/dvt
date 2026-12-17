/** Own the revision being edited and retain its attempt until the user changes it or receives an ACK. */
import {
  AcceptEntityIdentitySchema,
  type AcceptEntityIdentity,
  type EntityDefinition,
  type EntityModel,
  type EntityRevision,
} from '@dvt/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useBeforeUnload, useBlocker } from 'react-router';

import { useWorkspaceScopeGuard } from '../../components/shell/WorkspaceScopeGuard';
import { EntityFailure } from '../../ports/entities';
import type { WorkspaceScope } from '../../ports/sessionContext';
import { queryKeys } from '../../queries/queryKeys';
import { useEntityModelPort } from '../../services/AppServicesContext';
import type { EntityCopy } from './entityCopy';
import { beginEntity } from './entityDraft';

export function entityError(error: unknown, copy: EntityCopy): string {
  return error instanceof EntityFailure ? copy[error.reason] : copy.unavailable;
}

function useGuard(dirty: boolean, busy: boolean, copy: EntityCopy) {
  function canLeave(): boolean {
    if (busy) return false;
    return !dirty || window.confirm(copy.discard);
  }
  useWorkspaceScopeGuard(canLeave);
  useBlocker(() => !canLeave());
  useBeforeUnload((event) => {
    if (dirty || busy) event.preventDefault();
  });
  return canLeave;
}

export function useEntityEditor(scope: WorkspaceScope, scopeKey: string, copy: EntityCopy) {
  const port = useEntityModelPort();
  const client = useQueryClient();
  const queryKey = queryKeys.workspace.entities(scopeKey);
  const model = useQuery({
    queryKey,
    queryFn: ({ signal }) => port.get(scope, signal),
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
  const [selectedId, select] = useState<string>();
  const [draft, setDraft] = useState<AcceptEntityIdentity>();
  const [dirty, setDirty] = useState(false);
  const selected =
    model.data?.entities.find((row) => row.definition.id === selectedId) ?? model.data?.entities[0];

  const save = useMutation({
    mutationFn: (command: AcceptEntityIdentity) => port.accept(scope, command),
    retry: false,
    onSuccess: async (record) => {
      client.setQueryData<EntityModel>(queryKey, (current) => {
        if (!current) return current;
        const others = current.entities.filter((row) => row.definition.id !== record.definition.id);
        return { ...current, entities: [record, ...others] };
      });
      select(record.definition.id);
      setDraft(undefined);
      setDirty(false);
      await client.invalidateQueries({ queryKey });
    },
  });
  const canLeave = useGuard(dirty, save.isPending, copy);

  function open(record?: EntityRevision): void {
    if (!canLeave()) return;
    save.reset();
    setDirty(false);
    select(record?.definition.id);
    setDraft(record ? undefined : beginEntity());
  }

  function cancel(): void {
    if (!canLeave()) return;
    setDraft(undefined);
    setDirty(false);
    save.reset();
    void model.refetch();
  }

  function change(definition: EntityDefinition): void {
    if (!draft || save.isPending) return;
    save.reset();
    setDirty(true);
    setDraft({ ...draft, intentId: crypto.randomUUID(), definition });
  }

  function submit(): void {
    const parsed = AcceptEntityIdentitySchema.safeParse(draft);
    if (parsed.success && !save.isPending) save.mutate(parsed.data);
  }

  return {
    model,
    selected,
    draft,
    open,
    cancel,
    change,
    submit,
    save,
    edit: () => {
      save.reset();
      setDraft(beginEntity(selected));
    },
  };
}
