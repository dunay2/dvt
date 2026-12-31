/** Present the exact saved definition, its dependencies and the scope of consent. */
import type { DefinitionRemovalDetails } from '../canvasDefinitionRemoval';
import { ProjectDeletionAction } from './ProjectDeletionAction';
import { useProjectDeletion } from './ProjectFlowRemoval';
import { useProjectDeletionCopy } from './projectDeletionCopy';

type Copy = ReturnType<typeof useProjectDeletionCopy>;
function reason(target: DefinitionRemovalDetails, copy: Copy): string | undefined {
  if (target.blocked === 'unreadable') return copy.definition.unreadable;
  if (target.blocked === 'dependency') return copy.definition.dependency(target.consumer ?? '');
  return undefined;
}

function describe(target: DefinitionRemovalDetails, copy: Copy): string {
  return [
    copy.definition.description(target.flowTitle),
    target.incoming ? copy.definition.connections(target.incoming) : '',
    target.warehouseSources ? copy.flow.warehouse : '',
    copy.preserved,
  ]
    .filter(Boolean)
    .join(' ');
}

export function ProjectDefinitionAction({ id }: Readonly<{ id: string }>): JSX.Element | null {
  const action = useProjectDeletion((project) => project.definitions.get(id));
  const copy = useProjectDeletionCopy();
  if (!action) return null;
  const { details, identity, canSubmit, submit } = action;
  return (
    <ProjectDeletionAction
      key={identity}
      slot="delete-definition"
      title={copy.definition[details.kind](details.title)}
      description={describe(details, copy)}
      blocked={reason(details, copy)}
      canSubmit={canSubmit}
      onConfirm={submit}
    />
  );
}
