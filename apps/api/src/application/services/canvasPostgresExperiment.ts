/** Admit and replay a bounded Preview campaign under the protected graph, metadata and SQL grants. */
import { performance } from 'node:perf_hooks';

import {
  CanvasPostgresExperimentSchema,
  CanvasPostgresExperimentSubjectSchema,
  MeasureCanvasPostgresVariantsSchema,
  POSTGRES_PREVIEW_PROTOCOL,
  TRANSFORM_DATA_SAMPLE_DEFAULT_LIMIT,
  type CanvasPostgresExperiment,
  type CanvasPostgresExperimentHistory,
  type CanvasPostgresExperimentSubject,
  type MeasureCanvasPostgresVariantsRequest,
} from '@dvt/contracts';
import { sha256HexUtf8, jcsCanonicalize } from '@dvt/crypto';

import { AUTHORIZATION_ACTION } from '../ports/accessDecision.js';
import type { AuthorizedExecutionContext } from '../ports/authContract.js';
import {
  ExperimentUnavailable,
  type ICanvasExperimentStore,
  type IPreviewArtifacts,
  type IPostgresExperimentProbe,
  type PreviewMeasurementInput,
  type StoredExperiment,
} from '../ports/canvasPostgresExperiment.js';
import { CanvasPlanUnavailable } from '../ports/canvasPostgresPlanStore.js';

import type { AuthorizeCommandScopeService } from './authorizeCommandScopeService.js';
import { boundReceipt, verifiedHistory, verifyVariants } from './postgresExperiment/history.js';
import { ExperimentJournal } from './postgresExperiment/journal.js';
import { previewVariants } from './postgresExperiment/variants.js';
import {
  resolveCanvasPostgresTarget,
  type CanvasPostgresTargetPorts,
  type CanvasPostgresTarget,
} from './resolveCanvasPostgresTarget.js';
import { canReadPostgresInspection } from './resolvePostgresInspectionBinding.js';

type Dependencies = CanvasPostgresTargetPorts &
  Readonly<{
    store: ICanvasExperimentStore;
    authorizer: Pick<AuthorizeCommandScopeService, 'authorize'>;
    probe: IPostgresExperimentProbe;
    artifacts: IPreviewArtifacts;
  }>;

async function publishBoth(
  artifacts: IPreviewArtifacts,
  tenantId: string,
  variants: PreviewMeasurementInput['variants']
): Promise<CanvasPostgresExperiment['variants']> {
  try {
    const A = await artifacts.publish(tenantId, variants.A);
    const B = await artifacts.publish(tenantId, variants.B);
    return { A, B };
  } catch {
    throw new ExperimentUnavailable('artifact_unavailable');
  }
}

export class CanvasPostgresExperimentService {
  constructor(private readonly deps: Dependencies) {}

  async list(
    input: CanvasPostgresExperimentSubject,
    context: AuthorizedExecutionContext
  ): Promise<CanvasPostgresExperimentHistory> {
    const subject = CanvasPostgresExperimentSubjectSchema.parse(input);
    const target = await this.target(subject, context);
    const { variants } = await previewVariants(
      target,
      TRANSFORM_DATA_SAMPLE_DEFAULT_LIMIT,
      this.deps.probe
    );
    return this.history(target, variants);
  }

  async measure(
    input: MeasureCanvasPostgresVariantsRequest,
    context: AuthorizedExecutionContext
  ): Promise<CanvasPostgresExperiment> {
    const start = performance.now(),
      startedAt = new Date().toISOString();
    const request = MeasureCanvasPostgresVariantsSchema.parse(input);
    const target = await this.target(request.subject, context);
    const { scope, closure } = target.resolved;
    const previous = await this.deps.store.find(scope, request.requestId);
    const compile = performance.now();
    const measurement = await previewVariants(target, request.limit, this.deps.probe);
    const compilationMs = performance.now() - compile;
    if (previous) return this.replay(target, request, measurement, previous);
    const prior =
      request.targetVolume === undefined
        ? []
        : (await this.history(target, measurement.variants)).experiments;
    const variants = await publishBoth(this.deps.artifacts, scope.tenantId, measurement.variants);
    const evidence = CanvasPostgresExperimentSchema.parse({
      schemaVersion: 'canvas-postgres-experiment.v1',
      mode: 'preview',
      ...POSTGRES_PREVIEW_PROTOCOL,
      profile: closure.semanticDocument.profile,
      request,
      scope,
      connectionRef: closure.connectionRef,
      variants,
      parametersSha256: sha256HexUtf8(jcsCanonicalize([request.limit + 1])),
      startedAt,
      compilationMs,
      status: 'reserved',
      attempts: [],
    });
    const initial = { bindingSha256: target.bindingSha256, evidence };
    if (!(await this.deps.store.reserve(initial))) return this.replay(target, request, measurement);
    const journal = new ExperimentJournal(this.deps.store, initial, start, prior);
    return this.run(measurement, journal);
  }

  private async target(
    subject: CanvasPostgresExperimentSubject,
    context: AuthorizedExecutionContext
  ): Promise<CanvasPostgresTarget> {
    const target = await resolveCanvasPostgresTarget(this.deps, subject, context);
    const execute = await canReadPostgresInspection(
      this.deps.authorizer,
      target.resolved.scope,
      context,
      AUTHORIZATION_ACTION.workspaceSqlExecute
    );
    if (!execute) throw new CanvasPlanUnavailable('access_denied');
    return target;
  }

  private async history(
    target: CanvasPostgresTarget,
    variants: PreviewMeasurementInput['variants']
  ): Promise<CanvasPostgresExperimentHistory> {
    const records = await this.deps.store.list(target.resolved.scope, target.bindingSha256);
    return verifiedHistory(records, target, this.deps.artifacts, variants);
  }

  private async replay(
    target: CanvasPostgresTarget,
    request: MeasureCanvasPostgresVariantsRequest,
    measurement: PreviewMeasurementInput,
    previous?: StoredExperiment
  ): Promise<CanvasPostgresExperiment> {
    const record =
      previous ?? (await this.deps.store.find(target.resolved.scope, request.requestId));
    if (!record) throw new ExperimentUnavailable('storage_unavailable');
    const receipt = boundReceipt(target, record, request);
    await verifyVariants(this.deps.artifacts, receipt, measurement.variants);
    return receipt;
  }

  private async run(
    measurement: PreviewMeasurementInput,
    journal: ExperimentJournal
  ): Promise<CanvasPostgresExperiment> {
    try {
      const status = await this.deps.probe.measure(measurement, journal);
      return journal.finish(status);
    } catch (error) {
      if (error instanceof ExperimentUnavailable) throw error;
      return journal.finish('failed');
    }
  }
}
