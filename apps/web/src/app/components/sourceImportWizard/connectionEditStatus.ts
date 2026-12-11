import type { WarehouseConnectionEditor } from './useWarehouseConnectionEditor';

export function connectionEditStatus({
  state,
  selectedConnectionObject,
}: WarehouseConnectionEditor) {
  const { createConnectionForm, createConnectionFormOpen, renameConnectionFormOpen } = state;
  const hasCreateInput = [
    createConnectionForm.name,
    createConnectionForm.database,
    createConnectionForm.credentialRef,
  ].some((value) => value.length > 0);
  return {
    editing: createConnectionFormOpen || renameConnectionFormOpen,
    busy: state.isCreatingConnection || state.isRenamingConnection,
    dirtyCreate: createConnectionFormOpen && hasCreateInput,
    dirtyRename:
      renameConnectionFormOpen &&
      state.renameConnectionForm.name !== selectedConnectionObject?.name,
  };
}
