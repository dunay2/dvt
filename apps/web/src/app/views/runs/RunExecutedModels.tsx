/** Owned concern: resolve the scoped current definition of the model requested from Runs. */
import { useSyncExternalStore } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router';
import type { RunSnapshot } from '../../ports/runs';
import { useSessionContext } from '../../services/AppServicesContext';
import { projectRunModelLinks } from './runModelNavigation';
import { useRunStatesCopy } from './runStatesCopy';

export function RunExecutedModels({ snapshot }: Readonly<{ snapshot: RunSnapshot }>) {
  const session = useSessionContext();
  const scope = useSyncExternalStore(
    session.subscribeWorkspaceScope,
    session.getWorkspaceScopeSnapshot,
    session.getWorkspaceScopeSnapshot
  );
  const { copy } = useRunStatesCopy();
  const [params] = useSearchParams();
  const links = projectRunModelLinks(snapshot, scope, params);
  const unavailable = params.get('unavailable') === '1';
  if (!unavailable && links.length === 1) return <Navigate replace to={links[0]!.href} />;
  return (
    <section aria-label={copy.chooseRunModel}>
      {unavailable && <p role="status">{copy.unavailableRunModel}</p>}
      {!unavailable && links.length === 0 && <p>{copy.missingRunModel}</p>}
      {links.length > 0 && (
        <ul>
          {links.map((link) => (
            <li key={link.modelId}>
              <Link to={link.href}>{link.modelId}</Link>
            </li>
          ))}
        </ul>
      )}
      <Link to={'/runs/' + encodeURIComponent(snapshot.runId)}>{copy.backToRun}</Link>
    </section>
  );
}
