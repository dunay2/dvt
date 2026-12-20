/** Project only public dbt resource metadata and environment-scoped parameter defaults. */
import type { DbtProjectGraphProjection } from '@dvt/contracts';

import type {
  DbtProjectAnalysis,
  DbtProjectAnalysisResource,
  DbtProjectSourceIdentityRef,
} from '../ports/dbtProjectAnalysis.js';
import {
  WarehouseConnectionNotFoundError,
  type IWarehouseConnectionCatalog,
} from '../ports/warehouseSourceImport.js';
import type { WorkspaceStorageScope } from '../ports/workspaceFiles.js';

import { getCatalogConnection } from './dbtExecutionConnectionBinding.js';
import type { ProjectDbtGraphFromFilesInput } from './projectDbtGraphFromFilesUseCase.js';

const publishedMetadata = [
  'identifier',
  'freshnessEnabled',
  'originalFilePath',
  'descriptionFilePath',
  'sourceName',
  'description',
  'materialized',
] as const;

export async function projectDbtGraphNodes(
  args: Readonly<{
    input: ProjectDbtGraphFromFilesInput;
    analysis: DbtProjectAnalysis;
    connectionCatalog: Pick<IWarehouseConnectionCatalog, 'getConnection'>;
    connectionLookups: Map<string, ReturnType<IWarehouseConnectionCatalog['getConnection']>>;
  }>
) {
  const { input, analysis, connectionCatalog, connectionLookups } = args;
  return (
    await Promise.all(
      analysis.resources.map(async (resource) => {
        const sourceIdentity =
          input.includeGovernedSourceIdentity === true
            ? await resolveSourceIdentity(
                resource.sourceIdentityRef,
                input.scope,
                connectionCatalog,
                connectionLookups
              )
            : undefined;
        const projectedResource = projectAnalysisResource(resource, input.scope.environmentId);
        return {
          ...projectedResource,
          ...(input.includeGovernedSourceIdentity ? projectPhysicalBinding(resource) : {}),
          ...(sourceIdentity === undefined ? {} : { sourceIdentity }),
          visualEditability: resolveVisualEditability({
            codeOnlyReasons: resource.codeOnlyReasons,
            packageName: projectedResource.packageName,
            ...(resource.descriptionFilePath === undefined
              ? {}
              : { descriptionFilePath: resource.descriptionFilePath }),
            ...(analysis.projectRevision.projectName === undefined
              ? {}
              : { projectName: analysis.projectRevision.projectName }),
          }),
        };
      })
    )
  ).sort((left, right) => left.uniqueId.localeCompare(right.uniqueId));
}

function projectPhysicalBinding(resource: DbtProjectAnalysisResource) {
  if (resource.modelAlias) return { modelAlias: resource.modelAlias };
  const source = resource.sourceTableDeclaration;
  if (!source?.schema) return {};
  return {
    sourceLocation: {
      schema: source.schema,
      ...(source.database ? { database: source.database } : {}),
    },
  };
}

function projectAnalysisResource(resource: DbtProjectAnalysisResource, environmentId: string) {
  return {
    uniqueId: resource.uniqueId,
    resourceType: resource.resourceType,
    name: resource.name,
    packageName: resource.packageName,
    ...Object.fromEntries(
      publishedMetadata.flatMap((key) =>
        resource[key] === undefined ? [] : [[key, resource[key]]]
      )
    ),
    columns: resource.columns,
    tags: resource.tags,
    ...projectRunParameters(resource, environmentId),
    ...(resource.runParameterError ? { runParameterError: resource.runParameterError } : {}),
    ...(resource.testMetadata === undefined ? {} : { testMetadata: resource.testMetadata }),
  };
}

function projectRunParameters(resource: DbtProjectAnalysisResource, environmentId: string) {
  return resource.runParameters === undefined
    ? {}
    : {
        runParameters: resource.runParameters.map(({ environmentDefaults, ...definition }) => ({
          ...definition,
          ...(environmentDefaults && Object.hasOwn(environmentDefaults, environmentId)
            ? { environmentDefaults: { [environmentId]: environmentDefaults[environmentId]! } }
            : {}),
        })),
      };
}

export async function resolveSourceIdentity(
  identityRef: DbtProjectSourceIdentityRef | undefined,
  scope: WorkspaceStorageScope,
  connectionCatalog: Pick<IWarehouseConnectionCatalog, 'getConnection'>,
  connectionLookups?: Map<string, ReturnType<IWarehouseConnectionCatalog['getConnection']>>
): Promise<DbtProjectGraphProjection['nodes'][number]['sourceIdentity'] | undefined> {
  if (identityRef === undefined) return undefined;

  try {
    const connection = await getCatalogConnection(
      identityRef.connectionId,
      scope,
      connectionCatalog,
      connectionLookups
    );
    return {
      database: identityRef.database,
      connectionName: connection.name,
      schema: identityRef.schema,
      databaseUser: identityRef.databaseUser,
    };
  } catch (error) {
    if (error instanceof WarehouseConnectionNotFoundError) return undefined;
    throw error;
  }
}

function resolveVisualEditability(
  input: Readonly<{
    codeOnlyReasons: readonly string[];
    descriptionFilePath?: string;
    packageName: string;
    projectName?: string;
  }>
): DbtProjectGraphProjection['nodes'][number]['visualEditability'] {
  const reasons = [...new Set(input.codeOnlyReasons)].sort();
  if (
    input.projectName !== undefined &&
    input.packageName === input.projectName &&
    input.descriptionFilePath !== undefined
  ) {
    return {
      status: 'partially_editable',
      operations: ['yaml_description'],
      reasons,
    };
  }
  return {
    status: 'code_only',
    reasons: [
      ...new Set([
        ...reasons,
        ...(input.projectName !== undefined && input.packageName !== input.projectName
          ? ['external_package']
          : []),
      ]),
    ].sort(),
  };
}
