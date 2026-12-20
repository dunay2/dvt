/** Reconcile the displayed SQL identity with the active protected graph and warehouse binding. */
import { canvasPostgresPlanSubject, type CanvasPostgresPlanSubject } from '@dvt/contracts';
import { jcsCanonicalize, sha256HexUtf8 } from '@dvt/crypto';

import type { AuthorizedExecutionContext } from '../ports/authContract.js';
import { CanvasPlanUnavailable } from '../ports/canvasPostgresPlanStore.js';
import type { IWarehouseConnectionCatalog } from '../ports/warehouseSourceImport.js';

import type { ProjectCanvasSqlPresentation } from './projectCanvasSqlPresentation.js';
import { describeCanvasTransformSql } from './projectCanvasTransformSqlQuery.js';
import type {
  AuthorizedCanvasTransformProjection,
  ResolveCanvasTransformProjection,
} from './resolveCanvasTransformProjection.js';
import {
  resolvePostgresInspectionBinding,
  type PostgresInspectionBinding,
} from './resolvePostgresInspectionBinding.js';

export type CanvasPostgresTargetPorts = Readonly<{
  projection: Pick<ResolveCanvasTransformProjection, 'execute'>;
  presentation: Pick<ProjectCanvasSqlPresentation, 'canReadEvidence' | 'prepare'>;
  catalog: Pick<IWarehouseConnectionCatalog, 'getConnection'>;
}>;

export type CanvasPostgresTarget = Readonly<{
  subject: CanvasPostgresPlanSubject;
  resolved: AuthorizedCanvasTransformProjection;
  binding: PostgresInspectionBinding;
  bindingSha256: string;
}>;

export async function resolveCanvasPostgresTarget(
  ports: CanvasPostgresTargetPorts,
  subject: CanvasPostgresPlanSubject,
  context: AuthorizedExecutionContext
): Promise<CanvasPostgresTarget> {
  const resolved = await ports.projection.execute(subject, context);
  const { scope, closure } = resolved;
  if (!(await ports.presentation.canReadEvidence(scope, context)))
    throw new CanvasPlanUnavailable('access_denied');
  const current = canvasPostgresPlanSubject(describeCanvasTransformSql(subject, resolved));
  const { readableSqlSha256: _readable, ...original } = subject;
  if (jcsCanonicalize(original) !== jcsCanonicalize(current))
    throw new CanvasPlanUnavailable('binding_changed');
  const { connectionRef } = closure;
  const binding = await resolvePostgresInspectionBinding(ports.catalog, scope, connectionRef);
  if (!binding) throw new CanvasPlanUnavailable('binding_changed');
  const bindingSha256 = sha256HexUtf8(jcsCanonicalize({ scope, subject, connectionRef, binding }));
  return { subject, resolved, binding, bindingSha256 };
}

export async function resolveTargetSqlVariant(
  presentation: CanvasPostgresTargetPorts['presentation'],
  target: CanvasPostgresTarget,
  context: AuthorizedExecutionContext
): Promise<string | undefined> {
  const { subject, binding, resolved } = target;
  if (subject.readableSqlSha256 === undefined) return undefined;
  const { scope, projection, closure } = resolved;
  if (closure.literalConnections?.has(closure.transform.id))
    throw new CanvasPlanUnavailable('binding_changed');
  const prepared = await presentation.prepare(
    {
      scope,
      connectionRef: closure.connectionRef,
      ast: projection.ast,
      sql: projection.sql,
      generatedFromSubstrait: closure.externalProducers.size === 0,
    },
    context
  );
  if ('status' in prepared || prepared.readable === undefined)
    throw new CanvasPlanUnavailable('planner_unavailable');
  if (jcsCanonicalize(prepared.observed) !== jcsCanonicalize(binding))
    throw new CanvasPlanUnavailable('binding_changed');
  if (sha256HexUtf8(prepared.readable) !== subject.readableSqlSha256)
    throw new CanvasPlanUnavailable('binding_changed');
  return prepared.readable;
}
