/** Validate a whole saved Transform and prepare its derived files under the authority lock. */
import { canvasPostgresPlanSubject, type GraphDbtNativeModel } from '@dvt/contracts';
import { jcsCanonicalize, sha256HexUtf8 } from '@dvt/crypto';

import { CanvasTransformProjectionUnavailableError } from '../../ports/canvasTransformSql.js';
import type { IDbtProjectRootInventoryPort } from '../../ports/dbtProjectRootRelocation.js';
import type { PublishGraphDbtWorkspaceArtifactsInput } from '../../ports/graphDbtWorkspaceArtifactPublication.js';
import type { WorkspaceFileContent } from '../../ports/workspaceFiles.js';
import { describeCanvasTransformSql } from '../projectCanvasTransformSqlQuery.js';
import type { ResolveCanvasTransformProjection } from '../resolveCanvasTransformProjection.js';

import { nativeArtifactConflicts, nativeDbtModelArtifacts } from './nativeDbtModelArtifacts.js';
import { verifiedDbtSources } from './nativeDbtSourceCatalog.js';

type NativeInput = Extract<
  PublishGraphDbtWorkspaceArtifactsInput,
  { nativeModel: GraphDbtNativeModel }
>;
type ReadArtifact = (path: string) => Promise<WorkspaceFileContent | null>;

export class NativeDbtPublication {
  public constructor(
    private readonly projection: Pick<ResolveCanvasTransformProjection, 'execute'>,
    private readonly inventory: Pick<IDbtProjectRootInventoryPort, 'listFiles'>
  ) {}

  public async prepare(input: NativeInput, read: ReadArtifact) {
    const { scope, nativeModel } = input;
    const projected = await this.resolveReviewedModel(input);
    const catalog = await verifiedDbtSources(projected.closure.sources, read);
    const files = await nativeDbtModelArtifacts(
      scope,
      nativeModel,
      projected.projection,
      catalog.bindings
    );
    const paths = [...(await this.inventory.listFiles(scope, 'models'))].sort();
    const expectedInventory = { root: 'models', paths };
    const observedArtifacts = await Promise.all(
      [files.configuration, files.model, files.schema].map(async (proposed) => ({
        proposed,
        current: await read(proposed.path),
      }))
    );
    for (const source of catalog.files)
      observedArtifacts.push({ proposed: source, current: source });
    const current = new Map(
      observedArtifacts.map(({ proposed, current }) => [proposed.path, current])
    );
    const conflicts = nativeArtifactConflicts(files, current).map((file) => ({
      path: file.path,
      currentContentSha256: file.contentSha256 as string | null,
    }));
    const duplicate = paths.find(
      (path) =>
        path !== files.model.path && path.toLowerCase().endsWith('/' + nativeModel.name + '.sql')
    );
    if (duplicate)
      conflicts.push({
        path: duplicate,
        currentContentSha256: (await read(duplicate))?.contentSha256 ?? null,
      });
    const revisions = observedArtifacts.map(({ proposed, current }) => ({
      path: proposed.path,
      previous: current?.contentSha256 ?? null,
      next: sha256HexUtf8(proposed.content),
    }));
    const identity = jcsCanonicalize({ scope, nativeModel, revisions, expectedInventory });
    return {
      observedArtifacts,
      conflicts,
      expectedInventory,
      idempotencyKey: 'native-dbt:' + sha256HexUtf8(identity),
    };
  }

  private async resolveReviewedModel({ nativeModel, scope, context }: NativeInput) {
    const { canvasId, transformNodeId, semanticPlanSha256, name } = nativeModel;
    const request = { canvasId, transformNodeId, semanticPlanSha256 };
    const resolved = await this.projection.execute(request, context);
    const subject = canvasPostgresPlanSubject(describeCanvasTransformSql(request, resolved));
    if (
      jcsCanonicalize({ scope, nativeModel }) !==
      jcsCanonicalize({ scope: resolved.scope, nativeModel: { ...subject, name } })
    ) {
      throw new CanvasTransformProjectionUnavailableError('canvas_changed');
    }
    return resolved;
  }
}
