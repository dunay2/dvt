/** Bind a freshness command to the physical table behind the compiled source alias. */
import type { DbtProjectGraphProjection } from '@dvt/contracts';

import type { DbtProjectAnalysisResource } from '../../ports/dbtProjectAnalysis.js';

type Source = Pick<
  DbtProjectGraphProjection['nodes'][number],
  'originalFilePath' | 'sourceLocation' | 'identifier' | 'sourceName' | 'freshnessEnabled'
>;
export function matchesFreshnessTarget(
  resource: Source,
  result: DbtProjectAnalysisResource
): boolean {
  const declaration = result.sourceTableDeclaration;
  const location = resource.sourceLocation;
  if (!declaration || !location) return false;
  if (!resource.freshnessEnabled || !result.freshnessEnabled) return false;
  const identity = ['originalFilePath', 'sourceName', 'identifier'] as const;
  if (!identity.every((key) => resource[key] === result[key])) return false;
  return declaration.database === location.database && declaration.schema === location.schema;
}
