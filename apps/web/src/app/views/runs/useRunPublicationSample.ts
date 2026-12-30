/**
 * Owned concern: manage one explicit Run-result read and discard obsolete responses.
 * @baseline ADR-0066: Publication evidence is immutable; current rows are not.
 * @decision Keep transient state keyed to scope, Run, attempt, target and publication token.
 * @consequence Reopening or refreshing never presents cached rows as a newly verified result.
 * @version 1.0.0
 */
import { useEffect, useRef, useState } from 'react';
import type { RunSnapshot } from '../../ports/runs';
import type { WorkspaceScope } from '../../ports/sessionContext';
import {
  loadRunPublicationSample,
  runPublicationRequest,
  type RunPublicationSamplePorts,
  type RunPublicationSampleState,
} from '../../services/runs/runPublicationSample';

type SampleEntry = Readonly<{ identity: string; state: RunPublicationSampleState }>;

function currentSample(
  identity: string | undefined,
  entry: SampleEntry | null
): RunPublicationSampleState {
  if (identity === undefined) return { kind: 'unavailable' };
  return entry?.identity === identity ? entry.state : { kind: 'idle' };
}

export function useRunPublicationSample({
  snapshot,
  nodeId,
  scope,
  connections,
  samples,
  getScope,
}: RunPublicationSamplePorts &
  Readonly<{
    snapshot: RunSnapshot;
    nodeId: string;
    scope: WorkspaceScope;
    getScope: () => WorkspaceScope;
  }>) {
  const source = runPublicationRequest(snapshot, scope, nodeId);
  const identity = source?.identity;
  const request = useRef(0);
  const [entry, setEntry] = useState<SampleEntry | null>(null);
  useEffect(() => {
    setEntry(null);
    return () => {
      request.current += 1;
    };
  }, [identity]);

  async function load(): Promise<void> {
    if (!source) return;
    const { identity: requestIdentity } = source;
    const requestId = ++request.current;
    const isCurrent = () =>
      requestId === request.current &&
      requestIdentity === runPublicationRequest(snapshot, getScope(), nodeId)?.identity;
    if (!isCurrent()) return;
    setEntry({ identity: requestIdentity, state: { kind: 'loading' } });
    const state = await loadRunPublicationSample(
      source.evidence,
      { connections, samples },
      isCurrent
    );
    if (state !== null && isCurrent()) setEntry({ identity: requestIdentity, state });
  }
  return { state: currentSample(identity, entry), load };
}
