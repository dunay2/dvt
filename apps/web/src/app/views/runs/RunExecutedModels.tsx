/** Owned concern: resolve the scoped current definition of the model requested from Runs. */
import { useSyncExternalStore } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router';
import { Button } from '../../components/ui/button';
import type { RunSnapshot } from '../../ports/runs';
import { useSessionContext } from '../../services/AppServicesContext';
import styles from './RunDetail.module.css';
import { runModelsHref } from './runDetailNavigation';
import { useRunListOrigin } from './runListOrigin';
import { projectRunModelLinks } from './runModelNavigation';
import { useRunStatesCopy } from './runStatesCopy';

function useRunModelLinks(snapshot: RunSnapshot, params?: URLSearchParams) {
  const session = useSessionContext();
  const scope = useSyncExternalStore(
    session.subscribeWorkspaceScope,
    session.getWorkspaceScopeSnapshot,
    session.getWorkspaceScopeSnapshot
  );
  return projectRunModelLinks(snapshot, scope, params);
}

export function RunModelAction({ snapshot }: Readonly<{ snapshot: RunSnapshot }>) {
  const { copy } = useRunStatesCopy();
  const { state } = useRunListOrigin();
  const links = useRunModelLinks(snapshot);
  if (links.length === 0) return null;

  const href = links.length === 1 ? links[0]!.href : runModelsHref(snapshot.runId);
  return (
    <Button asChild size="sm" variant="ghost">
      <Link to={href} state={state}>
        {copy.modelLink}
      </Link>
    </Button>
  );
}

export function RunExecutedModels({ snapshot }: Readonly<{ snapshot: RunSnapshot }>) {
  const { copy } = useRunStatesCopy();
  const { state } = useRunListOrigin();
  const [params] = useSearchParams();
  const links = useRunModelLinks(snapshot, params);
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
