/** Owned concern: normalize protected Canvas draft query auth transport failures. */
import { workspaceFailureReason } from '../../services/workspace/workspaceFailure';

export type CanvasDraftAuthTransportPosture = 'none' | 'unauthorized_final';

export function deriveCanvasDraftAuthTransportPosture(args: {
  draftReadError: unknown;
}): CanvasDraftAuthTransportPosture {
  return workspaceFailureReason(args.draftReadError) === 'unauthorized'
    ? 'unauthorized_final'
    : 'none';
}
