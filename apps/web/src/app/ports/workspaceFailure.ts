/** Recovery reasons exposed to workspace clients. */
export type WorkspaceFailureReason =
  'network' | 'response' | 'unauthorized' | 'forbidden' | 'server' | 'conflict';

export class WorkspaceRejection extends Error {
  constructor(
    readonly reason: WorkspaceFailureReason,
    message: string
  ) {
    super(message);
  }
}
