/** Bind selected file-model references through the existing native analyzer and authority policy. */
import { readWorkspaceDbtModelReference, CompileGraphDbtModelsRequestSchema } from '@dvt/contracts';

import { AUTHORIZATION_ACTION } from '../ports/accessDecision.js';
import type { DbtModelOutputTarget, IDbtModelOutputTypes } from '../ports/dbtModelOutputTypes.js';
import {
  DbtModelProducerAccessDeniedError,
  type IDbtModelProducerResolver,
  type DbtModelProducer,
} from '../ports/dbtModelProducer.js';
import type { IDbtProjectAnalyzerPort } from '../ports/dbtProjectAnalysis.js';
import type { WorkspaceStorageScope } from '../ports/workspaceFiles.js';

import type { AuthorizeCommandScopeService } from './authorizeCommandScopeService.js';
import type { CanvasAuthoringAuthorityPolicy } from './canvasAuthoringAuthorityPolicy.js';
import {
  publishDbtModelOccurrences,
  type DbtModelOccurrence,
} from './dbtModelProducerPublication.js';
import type { ProjectDbtGraphFromFilesUseCase } from './projectDbtGraphFromFilesUseCase.js';

type ProducerNodes = Parameters<IDbtModelProducerResolver['resolve']>[0];
type ProducerContext = Parameters<IDbtModelProducerResolver['resolve']>[1];

function assertModelFileAuthority(node: ProducerNodes[number]): void {
  if (node.pluginId !== 'dvt' || node.role !== 'transform')
    throw new Error('A file-model reference cannot carry competing semantic authority.');
  if (
    !['transform', 'dvt:transform'].includes(node.kind) ||
    node.metadata?.['transformAuthoring'] != null
  )
    throw new Error('A file-model reference cannot carry competing semantic authority.');
}

function collectModelOccurrences(nodes: ProducerNodes) {
  const groups = new Map<string, DbtModelOccurrence[]>();
  for (const node of nodes) {
    const reference = readWorkspaceDbtModelReference(node);
    if (reference == null) continue;
    assertModelFileAuthority(node);
    const group = groups.get(reference.canvasId) ?? [];
    group.push({ nodeId: node.id, reference });
    groups.set(reference.canvasId, group);
  }
  return groups;
}

export class ResolveDbtModelProducers implements IDbtModelProducerResolver {
  public constructor(
    private readonly deps: Readonly<{
      analyzer: IDbtProjectAnalyzerPort;
      authorityPolicy: Pick<CanvasAuthoringAuthorityPolicy, 'resolve'>;
      projectGraph: Pick<ProjectDbtGraphFromFilesUseCase, 'projectValidatedAnalysis'>;
      authorizer: Pick<AuthorizeCommandScopeService, 'authorize'>;
      outputTypes: IDbtModelOutputTypes;
    }>
  ) {}

  public async resolve(
    nodes: Parameters<IDbtModelProducerResolver['resolve']>[0],
    context: Parameters<IDbtModelProducerResolver['resolve']>[1]
  ): ReturnType<IDbtModelProducerResolver['resolve']> {
    const groups = collectModelOccurrences(nodes);
    const results = new Map<string, DbtModelProducer>();
    if (groups.size === 0) return results;
    const scope = await this.authorizedScope(context);
    for (const [canvasId, group] of groups) {
      await this.publishGroup({ scope, canvasId, group, results });
    }
    return results;
  }

  private async authorizedScope(context: ProducerContext) {
    const permission = await this.deps.authorizer.authorize(
      context.principal,
      { ...context.scope, action: AUTHORIZATION_ACTION.workspaceFilesView },
      context.requestId
    );
    const projectId = context.scope.projectId?.value;
    const environmentId = context.scope.environmentId?.value;
    if (!permission.ok) throw new DbtModelProducerAccessDeniedError();
    if (projectId == null || environmentId == null)
      throw new Error('Scoped file-model access is unavailable.');
    return { tenantId: context.scope.tenantId.value, projectId, environmentId };
  }

  private async publishGroup(
    args: Readonly<{
      scope: WorkspaceStorageScope;
      canvasId: string;
      group: DbtModelOccurrence[];
      results: Map<string, DbtModelProducer>;
    }>
  ): Promise<void> {
    const { scope, canvasId, group, results } = args;
    const binding = await this.deps.authorityPolicy.resolve({ ...scope, canvasId });
    if (binding.authority.kind !== 'dbt-project-files')
      throw new Error('File-model authority is unavailable.');
    const selectors = [...new Set(group.map(({ reference }) => reference.uniqueId))].sort();
    CompileGraphDbtModelsRequestSchema.parse({ canvasId, selectors });
    const analysis = await this.deps.analyzer.analyze({
      scope,
      projectRoot: binding.authority.projectRoot,
      operation: {
        kind: 'compile',
        selectors: selectors.map((uniqueId) => uniqueId.slice('model.'.length)),
      },
    });
    let verifiedTarget: DbtModelOutputTarget | undefined;
    const projection = await this.deps.projectGraph.projectValidatedAnalysis(
      {
        scope,
        canvasId,
        onVerifiedTarget: (target) => {
          verifiedTarget = target;
        },
      },
      { scope, analysis }
    );
    const target = projection.executionTarget;
    const currentPublication = analysis.status === 'valid' && projection.freshness === 'fresh';
    const previewable = currentPublication && projection.capabilities.canPreview;
    if (!previewable || target?.connectionRef.provider !== 'postgres')
      throw new Error('A current PostgreSQL model publication is required.');
    for (const uniqueId of selectors) {
      await publishDbtModelOccurrences({
        uniqueId,
        occurrences: group.filter(({ reference }) => reference.uniqueId === uniqueId),
        analysis,
        projection,
        verifiedTarget,
        outputTypes: this.deps.outputTypes,
        results,
        connection: target.connectionRef,
      });
    }
  }
}
