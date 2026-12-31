/**
 * Owned concern: bind fixture tests to their compiled model without scheduling its materialization.
 * @baseline ADR-0060: the native project owns the target identity and path.
 * @decision Add the model to compilation only and match the test against that same model.
 * @consequence Missing SQL, retargeting and a moved YAML cannot enable a unit test.
 */
import type { DbtProjectGraphProjection } from '@dvt/contracts';

import type { DbtProjectAnalysisResource } from '../../ports/dbtProjectAnalysis.js';

type UnitResource = Pick<
  DbtProjectGraphProjection['nodes'][number],
  'uniqueId' | 'originalFilePath' | 'testMetadata'
>;

export function unitTestTargets(
  selected: DbtProjectGraphProjection['nodes'],
  nodes: DbtProjectGraphProjection['nodes']
) {
  const ids = new Set(
    selected
      .filter((node) => node.resourceType === 'unit_test')
      .map((node) => node.testMetadata?.targetUniqueId)
  );
  if (!ids.size) return {};
  return {
    unitTargets: nodes.filter((node) => node.resourceType === 'model' && ids.has(node.uniqueId)),
  };
}

export function confirmedModels(
  targets: readonly UnitResource[],
  compiled: ReadonlyMap<string, DbtProjectAnalysisResource>
): ReadonlySet<string> {
  const ids = new Set<string>();
  for (const target of targets) {
    const model = compiled.get(target.uniqueId);
    if (model?.resourceType !== 'model') continue;
    if (model.originalFilePath === target.originalFilePath && model.compiledSql?.trim())
      ids.add(target.uniqueId);
  }
  return ids;
}

export function matchesUnitTest(
  resource: UnitResource,
  result: DbtProjectAnalysisResource,
  models: ReadonlySet<string>
): boolean {
  const target = resource.testMetadata?.targetUniqueId;
  if (!target || !models.has(target)) return false;
  return (
    result.testMetadata?.targetUniqueId === target &&
    result.originalFilePath === resource.originalFilePath
  );
}
