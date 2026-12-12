/** Distinguish an exact retry from an edit made against a superseded graph. */
import type { WorkspaceGraphAuthoringDraft } from '@dvt/contracts';
import { jcsCanonicalize, sha256HexUtf8 } from '@dvt/crypto';

import {
  type RebindWarehouseSourceInput,
  type RebindWarehouseSourceOutput,
  WarehouseSourceRebindStaleRevisionError,
} from '../ports/warehouseSourceRebind.js';

import { persistedSourceBinding } from './warehouseLogicalSource.js';

type Intent = Readonly<{
  requestHash: string;
  revision: string;
  receipt?: RebindWarehouseSourceOutput;
}>;

export function resolveSourceRebindRevision(
  command: RebindWarehouseSourceInput,
  current: string,
  draft: WorkspaceGraphAuthoringDraft
): Intent {
  const { scope, nodeId, connectionId, sourceObjectId, expectedRevision, idempotencyKey } = command;
  const target = { scope, nodeId, connectionId, sourceObjectId };
  const payload =
    expectedRevision === undefined ? target : { ...target, expectedRevision, idempotencyKey };
  const requestHash = sha256HexUtf8(jcsCanonicalize(payload));
  const revision = `source-rebind-${requestHash}`;
  if (expectedRevision === undefined || expectedRevision === current)
    return { requestHash, revision };
  if (revision !== current) throw new WarehouseSourceRebindStaleRevisionError();
  const ref = persistedSourceBinding(draft, nodeId);
  verifyReplay(command, ref);
  return {
    requestHash,
    revision,
    receipt: {
      schemaVersion: 'source-rebind-result.v1',
      nodeId,
      draftRevision: revision,
      connectedSourceRef: ref,
    },
  };
}

function verifyReplay(
  command: RebindWarehouseSourceInput,
  ref: RebindWarehouseSourceOutput['connectedSourceRef']
): void {
  if (
    ref.connectionRef.connectionId !== command.connectionId ||
    ref.sourceObjectId !== command.sourceObjectId
  )
    throw new WarehouseSourceRebindStaleRevisionError();
}
