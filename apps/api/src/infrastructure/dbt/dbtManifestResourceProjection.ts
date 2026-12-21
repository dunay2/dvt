/**
 * Owned concern: project supported native dbt resources and their compilation evidence.
 * @decision Keep native language and file boundaries when reading compiled SQL.
 * @consequence Parse-only, blank or absent SQL is never synthesized into compilation evidence.
 */
import { isDbtPythonFile, RunParameterDefinitionsSchema } from '@dvt/contracts';

import type { DbtProjectAnalysisResource } from '../../application/ports/dbtProjectAnalysis.js';

import {
  admitsFreshnessCheck,
  projectTestMetadata,
  projectSourceIdentityRef,
  projectSourceTableDeclaration,
  resolveDescriptionFilePath,
} from './dbtManifestResourceMetadata.js';
import {
  record,
  stringValue,
  normalizeManifestPath,
  collectionValues,
  stringArray,
} from './dbtManifestValueReaders.js';

export const SUPPORTED_RESOURCE_TYPES = new Set([
  'source',
  'model',
  'seed',
  'snapshot',
  'test',
  'unit_test',
  'exposure',
  'metric',
]);

function readCompiledSql(
  resource: Record<string, unknown>,
  type: string,
  filePath: string | undefined
) {
  if (!['model', 'test', 'snapshot'].includes(type)) return;
  if (isDbtPythonFile(filePath)) return;
  const language = stringValue(resource.language);
  if ((language ?? 'sql').toLowerCase() !== 'sql') return;
  return stringValue(resource.compiled_code);
}

function projectColumns(value: unknown, resourceType: DbtProjectAnalysisResource['resourceType']) {
  const columns = collectionValues(value)
    .map((columnValue) => {
      const column = record(columnValue);
      const columnName = stringValue(column.name);
      if (columnName === undefined) return null;
      return {
        name: columnName,
        ...(stringValue(column.data_type) === undefined
          ? {}
          : { dataType: stringValue(column.data_type) }),
        ...(stringValue(column.description) === undefined
          ? {}
          : { description: stringValue(column.description) }),
      };
    })
    .filter((column): column is NonNullable<typeof column> => column !== null);
  // Model declarations bind by ordinal. Keep the existing canonical order for other resources.
  return resourceType === 'model'
    ? columns
    : columns.sort((left, right) => left.name.localeCompare(right.name));
}

export function projectResource(
  value: unknown,
  rootProjectName: string,
  operation: 'compile' | 'parse'
): DbtProjectAnalysisResource | null {
  const resource = record(value);
  const resourceType = stringValue(resource.resource_type);
  const uniqueId = stringValue(resource.unique_id);
  const name = stringValue(resource.name);
  const packageName = stringValue(resource.package_name);
  if (
    resourceType === undefined ||
    !SUPPORTED_RESOURCE_TYPES.has(resourceType) ||
    uniqueId === undefined ||
    name === undefined ||
    packageName === undefined
  ) {
    return null;
  }

  const projectedType = resourceType as DbtProjectAnalysisResource['resourceType'];
  const meta = record(record(resource.config).meta);
  const declaration = projectedType === 'model' ? record(meta.dvt).run_parameters : undefined;
  const parameters =
    declaration === undefined ? undefined : RunParameterDefinitionsSchema.safeParse(declaration);
  const originalFilePath = stringValue(resource.original_file_path);
  const normalizedOriginalFilePath =
    originalFilePath === undefined ? undefined : normalizeManifestPath(originalFilePath);
  const patchPath = stringValue(resource.patch_path);
  const descriptionFilePath = resolveDescriptionFilePath({
    patchPath,
    normalizedOriginalFilePath,
    resourcePackageName: packageName,
    rootProjectName,
  });
  const description = typeof resource.description === 'string' ? resource.description : undefined;
  const columns = projectColumns(resource.columns, projectedType);
  const testMetadata = projectTestMetadata(resource);
  const compiledSql = readCompiledSql(resource, projectedType, normalizedOriginalFilePath);
  const fqn = operation === 'compile' ? resource.fqn : undefined;
  const modelAlias = projectedType === 'model' ? stringValue(resource.alias) : undefined;
  const sourceIdentityRef = projectSourceIdentityRef(resource, projectedType);
  const identifier = projectedType === 'source' ? stringValue(resource.identifier) : undefined;
  const sourceTableDeclaration = projectSourceTableDeclaration({
    resource,
    resourceType: projectedType,
    rootProjectName,
    uniqueId,
    name,
    packageName,
    normalizedOriginalFilePath,
    identifier,
  });

  return {
    uniqueId,
    resourceType: projectedType,
    ...(parameters?.success === true ? { runParameters: parameters.data } : {}),
    ...(parameters?.success === false ? { runParameterError: 'invalid_declaration' as const } : {}),
    name,
    ...(modelAlias === undefined || modelAlias === name ? {} : { modelAlias }),
    ...(admitsFreshnessCheck(resource) ? { freshnessEnabled: true as const } : {}),
    ...(identifier === undefined ? {} : { identifier }),
    packageName,
    ...(normalizedOriginalFilePath === undefined
      ? {}
      : { originalFilePath: normalizedOriginalFilePath }),
    ...(descriptionFilePath === undefined ? {} : { descriptionFilePath }),
    ...(stringValue(resource.source_name) === undefined
      ? {}
      : { sourceName: stringValue(resource.source_name) }),
    ...(description === undefined ? {} : { description }),
    ...(stringValue(record(resource.config).materialized) === undefined
      ? {}
      : { materialized: stringValue(record(resource.config).materialized) }),
    columns,
    tags: [...new Set(stringArray(resource.tags))].sort(),
    ...(testMetadata === undefined ? {} : { testMetadata }),
    ...(compiledSql === undefined ? {} : { compiledSql }),
    ...(Array.isArray(fqn) && fqn.every((part): part is string => typeof part === 'string')
      ? { fqn }
      : {}),
    ...(sourceIdentityRef === undefined ? {} : { sourceIdentityRef }),
    ...(sourceTableDeclaration === undefined ? {} : { sourceTableDeclaration }),
    codeOnlyReasons: ['phase_two_read_only_projection'],
  };
}
