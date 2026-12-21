/** Owned concern: define the browser query port for a file-authoritative dbt graph. */
import type { CanvasAuthoringAuthorityBinding, DbtProjectGraphProjection } from '@dvt/contracts';

import type { WorkspaceScope } from './sessionContext';

export type DbtProjectGraphRead = Readonly<{
  scope: Readonly<WorkspaceScope>;
  signal: AbortSignal;
}>;

export type DbtProjectFilesAuthorityBinding = CanvasAuthoringAuthorityBinding &
  Readonly<{
    authority: {
      kind: 'dbt-project-files';
      projectRoot: string;
    };
  }>;

export interface IDbtProjectGraphQueryPort {
  getProjectGraph(
    authorityBinding: DbtProjectFilesAuthorityBinding,
    read: DbtProjectGraphRead
  ): Promise<DbtProjectGraphProjection>;
}
