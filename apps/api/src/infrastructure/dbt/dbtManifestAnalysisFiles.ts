/** Read SQL analyses as file metadata. They are never executable graph nodes. */
import { DbtAnalysisFileSchema } from '@dvt/contracts';

import type { DbtNativeAnalysisFile } from '../../application/ports/dbtProjectAnalysis.js';

import { normalizeManifestPath, record, stringValue } from './dbtManifestValueReaders.js';

function qualifiedName(value: unknown, projectName: string): readonly string[] | undefined {
  if (!Array.isArray(value) || value[0] !== projectName) return;
  if (!value.every((part) => typeof part === 'string' && part.trim().length > 0)) return;
  return value;
}

export function projectDbtAnalysisFile(
  candidate: unknown,
  projectName: string,
  operation: 'compile' | 'parse'
): DbtNativeAnalysisFile | undefined {
  const node = record(candidate);
  if (node.resource_type !== 'analysis' || node.package_name !== projectName) return;
  const fqn = qualifiedName(node.fqn, projectName);
  const file = DbtAnalysisFileSchema.safeParse({
    uniqueId: node.unique_id,
    name: node.name,
    originalFilePath: normalizeManifestPath(stringValue(node.original_file_path) ?? ''),
    dependencyUniqueIds: record(node.depends_on).nodes,
  });
  if (!file.success || !fqn) return;
  if (file.data.uniqueId !== 'analysis.' + projectName + '.' + file.data.name) return;
  const compiledSql =
    operation === 'compile' && node.compiled === true ? stringValue(node.compiled_code) : undefined;
  return {
    ...file.data,
    dependencyUniqueIds: file.data.dependencyUniqueIds.sort(),
    resourceType: 'analysis',
    packageName: projectName,
    fqn,
    ...(compiledSql === undefined ? {} : { compiledSql }),
  };
}
