/** Bind one transient SQL document to its authorized, immutable file identity. */
import {
  DbtModelPreviewSqlSchema,
  type DbtModelPreviewSql,
  type DbtModelSqlSelection,
  type DbtProjectGraphProjection,
} from '@dvt/contracts';

import type { DbtProjectAnalysis } from '../../ports/dbtProjectAnalysis.js';

type Selection = Pick<
  DbtProjectGraphProjection['nodes'][number],
  'resourceType' | 'uniqueId' | 'originalFilePath'
>;

function singleModel<T extends Selection>(resources: readonly T[], id: string): T | undefined {
  const matches = resources.filter((resource) => resource.uniqueId === id);
  if (matches.length !== 1) return;
  return matches[0]?.resourceType === 'model' ? matches[0] : undefined;
}

function savedAtRevision(
  analysis: DbtProjectAnalysis,
  resource: Selection,
  revision: string
): boolean {
  const matches = analysis.semanticEvidence.files.filter(
    (file) => file.path === resource.originalFilePath
  );
  if (matches.length !== 1) return false;
  return matches[0]?.kind === 'model' && matches[0].revisionSha256 === revision;
}

export function dbtModelPreviewSql(
  request: DbtModelSqlSelection,
  selected: readonly Selection[],
  analysis: DbtProjectAnalysis
): DbtModelPreviewSql | undefined {
  const resource = singleModel(selected, request.uniqueId);
  const model = singleModel(analysis.resources, request.uniqueId);
  if (!model || !resource) return;
  if (model.originalFilePath !== resource.originalFilePath) return;
  if (!savedAtRevision(analysis, resource, request.fileSha256)) return;

  const dependencyUniqueIds = analysis.dependencies
    .filter((edge) => edge.relation === 'dependency' && edge.targetUniqueId === request.uniqueId)
    .map((edge) => edge.sourceUniqueId)
    .sort();
  const result = DbtModelPreviewSqlSchema.safeParse({
    ...request,
    originalFilePath: model.originalFilePath,
    compiledSql: model.compiledSql,
    dependencyUniqueIds,
  });
  return result.success ? result.data : undefined;
}
