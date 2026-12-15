/** Owned concern: resolve the scoped current definition of the model requested from Runs. */
import { useSyncExternalStore } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router';
import type { RunSnapshot } from '../../ports/runs';
import { useSessionContext } from '../../services/AppServicesContext';
import styles from './RunDetail.module.css';
import { useRunListOrigin } from './runListOrigin';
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
  const { state } = useRunListOrigin();
  const [params] = useSearchParams();
  const links = projectRunModelLinks(snapshot, scope, params);
  const unavailable = params.get('unavailable') === '1';
  if (!unavailable && links.length === 1)
    return <Navigate replace state={state} to={links[0]!.href} />;
  return (
    <section className={styles.models} aria-label={copy.chooseRunModel}>
      {unavailable && <p role="status">{copy.unavailableRunModel}</p>}
      {!unavailable && links.length === 0 && <p>{copy.missingRunModel}</p>}
      {links.length > 0 && (
        <div>
          <h2>{copy.chooseRunModel}</h2>
          <ul>
            {links.map((link) => (
              <li key={link.modelId}>
                <Link state={state} to={link.href}>
                  {link.modelId}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
      <Link state={state} to={'/runs/' + encodeURIComponent(snapshot.runId)}>
        {copy.backToRun}
      </Link>
    </section>
  );
}
