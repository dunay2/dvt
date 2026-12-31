/** Bind consent to the foreground Flow and the revision that the operator actually saw. */
import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { InspectorDrafts } from '../CanvasInspectorDrafts';
import type { ProjectRemoval, ProjectRemovalTarget } from '../canvasProjectRemoval';
import { ProjectDeletionAction, useDeletionSubmission } from './ProjectDeletionAction';
import { useProjectDeletionCopy } from './projectDeletionCopy';

type Props = Readonly<{
  scopeKey: string | null | undefined;
  removal: ProjectRemoval | undefined;
}>;
const Removal = createContext<Props | null>(null);

export function ProjectFlowRemoval({
  scopeKey,
  removal,
  children,
}: Props & Readonly<{ children: ReactNode }>): JSX.Element {
  const value = useMemo(() => ({ scopeKey, removal }), [scopeKey, removal]);
  return <Removal.Provider value={value}>{children}</Removal.Provider>;
}

function describeRemoval(
  details: ProjectRemoval['details'],
  copy: ReturnType<typeof useProjectDeletionCopy>
): string {
  return [
    copy.flow.description(details.count, details.successorTitle ?? ''),
    details.warehouseSources ? copy.flow.warehouse : '',
    copy.preserved,
  ]
    .filter(Boolean)
    .join(' ');
}

export function useProjectDeletion<T extends ProjectRemovalTarget>(
  read: (project: ProjectRemoval) => T | undefined
) {
  const { scopeKey, removal } = useContext(Removal) ?? {};
  const drafts = useContext(InspectorDrafts);
  const details = removal && read(removal);
  const live = details
    ? { ownerId: removal.ownerId, details, execute: removal.execute }
    : undefined;
  const { offer, submit } = useDeletionSubmission(scopeKey, live);
  if (!scopeKey || !offer) return null;
  return {
    details: offer.details,
    identity: JSON.stringify([scopeKey, offer.ownerId, offer.details]),
    canSubmit: () => drafts?.size === 0,
    submit,
  };
}

export function RemoveFlowAction({ id }: Readonly<{ id: string }>): JSX.Element | null {
  const copy = useProjectDeletionCopy();
  const action = useProjectDeletion((project) =>
    project.details.id === id ? project.details : undefined
  );
  if (!action) return null;
  const { details, identity, canSubmit, submit } = action;
  return (
    <ProjectDeletionAction
      key={identity}
      slot="delete-flow"
      title={copy.flow.action(details.title)}
      description={describeRemoval(details, copy)}
      blocked={details.blocked ? copy.flow[details.blocked] : undefined}
      canSubmit={canSubmit}
      onConfirm={submit}
    />
  );
}
