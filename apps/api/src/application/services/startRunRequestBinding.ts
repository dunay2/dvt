/** Bind one authorized StartRun request to a stable, platform-generated execution ID. */
import type { StartRunCommand } from '@dvt/contracts';
import { jcsCanonicalize, sha256HexUtf8 } from '@dvt/crypto';

import type { AuthorizedCommandExecutionContext } from '../ports/authContract.js';
import type { DuplicateRunProbe, DuplicateRunProbeResult } from '../ports/DuplicateRunProbe.js';
import type { StartRunRequestIdentityStore } from '../ports/startRunRequestIdentity.js';

export class StartRunRequestBinding {
  constructor(
    private readonly store: StartRunRequestIdentityStore,
    private readonly duplicateProbe: DuplicateRunProbe
  ) {}

  resolve(
    key: string,
    { runId, ...intent }: StartRunCommand,
    { principal, scope }: AuthorizedCommandExecutionContext
  ): Promise<string | null> {
    return this.store.bind({
      keyHash: sha256HexUtf8(key),
      requestHash: sha256HexUtf8(
        jcsCanonicalize({
          actor: [principal.principalType, principal.principalId],
          workspace: scope,
          intent,
          version: 1,
        })
      ),
      proposedRunId: runId,
    });
  }

  async observeReceipt(
    context: AuthorizedCommandExecutionContext,
    runId: string
  ): Promise<DuplicateRunProbeResult['kind']> {
    const match = await this.duplicateProbe.findExisting(context.scope.tenantId.value, runId);
    return match.kind;
  }
}
