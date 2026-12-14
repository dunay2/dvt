/** Decide which project can supply commands for an open file, without reading or mutating it. */
import type { DbtProjectGraphProjection } from '@dvt/contracts';

import type { DbtProjectFilesAuthorityBinding } from '../../ports/dbtProjectGraph';
import type { FileContent } from '../../ports/workspace';

type Binding = DbtProjectGraphProjection['authorityBinding'];
export function matchesBinding(actual: Binding, expected: Binding): boolean {
  if (
    actual.authority.kind !== 'dbt-project-files' ||
    expected.authority.kind !== 'dbt-project-files'
  )
    return false;
  return (
    actual.canvasId === expected.canvasId &&
    actual.authority.projectRoot === expected.authority.projectRoot
  );
}

export function resolveBinding(
  file: FileContent | undefined,
  explicit: Binding | undefined
): DbtProjectFilesAuthorityBinding | undefined {
  if (!file) return;
  const resolution = file.authoringAuthority;
  if (resolution?.kind === 'unresolved') return;
  const accepted = resolution?.binding ?? explicit;
  if (accepted?.authority.kind !== 'dbt-project-files') return;
  if (!matchesBinding(explicit ?? accepted, accepted)) return;
  return { ...accepted, authority: accepted.authority };
}

function rejectedAuthority(
  file: FileContent | undefined,
  provided: DbtProjectGraphProjection | undefined
): boolean {
  if (provided) return true;
  const resolution = file?.authoringAuthority;
  if (resolution?.kind === 'resolved')
    return resolution.binding.authority.kind === 'dbt-project-files';
  return resolution?.kind === 'unresolved' && resolution.reason === 'mixed_authority';
}

type FileProjectContext = Readonly<{
  project: DbtProjectGraphProjection | undefined;
  status: 'inactive' | 'ready' | 'checking' | 'unavailable';
}>;

export function fileProjectContext(
  input: Readonly<{
    eligible: boolean;
    allowed: boolean;
    file: FileContent | undefined;
    provided: DbtProjectGraphProjection | undefined;
    binding: DbtProjectFilesAuthorityBinding | undefined;
    candidate: DbtProjectGraphProjection | undefined;
    failed: boolean;
  }>
): FileProjectContext {
  const { eligible, binding, candidate } = input;
  if (!eligible || !input.allowed) return { project: undefined, status: 'inactive' };
  if (!binding)
    return {
      project: undefined,
      status: rejectedAuthority(input.file, input.provided) ? 'unavailable' : 'inactive',
    };
  if (!candidate) return { project: undefined, status: input.failed ? 'unavailable' : 'checking' };
  if (!matchesBinding(candidate.authorityBinding, binding))
    return { project: undefined, status: 'unavailable' };
  return { project: candidate, status: 'ready' };
}
