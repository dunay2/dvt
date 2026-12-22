/** Bind consent to the foreground Flow and the revision that the operator actually saw. */
import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { InspectorDrafts } from '../CanvasInspectorDrafts';
import type { FlowRemoval } from '../canvasProjectFlowRemoval';
import { ProjectDeletionAction, useDeletionSubmission } from './ProjectDeletionAction';
import { useProjectDeletionCopy } from './projectDeletionCopy';

type Props = Readonly<{
  scopeKey: string | null | undefined;
  removal: FlowRemoval | undefined;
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
  details: FlowRemoval['details'],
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

export function RemoveFlowAction({ id }: Readonly<{ id: string }>): JSX.Element | null {
  const state = useContext(Removal);
  const drafts = useContext(InspectorDrafts);
  const copy = useProjectDeletionCopy();
  const { offer: removal, submit } = useDeletionSubmission(state?.scopeKey, state?.removal);
  if (!state?.scopeKey) return null;
  if (removal?.details.id !== id) return null;
  const { details } = removal;
  return (
    <ProjectDeletionAction
      key={JSON.stringify([state.scopeKey, removal.ownerId, details])}
      slot="delete-flow"
      title={copy.flow.action(details.title)}
      description={describeRemoval(details, copy)}
      blocked={details.blocked ? copy.flow[details.blocked] : undefined}
      canSubmit={() => drafts?.size === 0}
      onConfirm={submit}
    />
  );
}
