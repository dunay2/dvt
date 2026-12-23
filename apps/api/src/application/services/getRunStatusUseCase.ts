import type { IStoredPlanArtifactReader, IStoredPlanRefReader } from '@dvt/artifacts';
import type {
  EventEnvelope,
  PlanRecord,
  PlanRef,
  RunMetadata,
  ScopedPlanId,
  WorkflowSnapshot,
} from '@dvt/contracts';
import {
  RunMetadataNotFoundError,
  type IPlanIntegrityValidator,
  type IRunEnrichmentService,
  type IRunStateStoreRead,
  type IWorkflowEngine,
} from '@dvt/engine';
import type { IPlanExecutabilityValidator } from '@dvt/planner';

import type { IStartRunTargetAdapterRegistry } from '../ports/IStartRunTargetAdapterRegistry.js';
import {
  type IRunCancellationReceiptStore,
  toRunCancellationReceiptKey,
} from '../ports/runCancellationReceiptStore.js';
import type { IRunExecutionContextReferenceReader } from '../ports/runExecutionContextReferenceReader.js';
import type { IRunExecutionContextRequirementResolver } from '../ports/runExecutionContextRequirementResolver.js';
import type {
  AuthorizedQueryExecutionContext,
  GetRunStatusQuery,
  GetRunStatusResult,
  IGetRunStatusUseCase,
  IRunSnapshotStalenessReader,
  IRunStatusStalenessTelemetry,
  RunSnapshotStaleness,
} from '../ports/runtime.js';

import { cancellationReceiptCanAffectAvailability } from './runControlPolicy.js';
import { confirmedPostgresPublications } from './runDvtPostgresPublicationEvidence.js';
import { runMetadataToEngineRunRef } from './runMetadataToEngineRunRef.js';
import { projectRunOperationalTruth, sanitizeCanonicalRunStatus } from './runOperationalTruth.js';
import { projectRunPlanEvidence } from './runPlanProvenance.js';
import { deriveRunReadEvidenceModel, type RunReadEvidenceModel } from './runReadEvidenceModel.js';
import { resolveRunRecoveryContextTrust } from './runRecoveryContextTrust.js';
import { resolveRunRecoveryPlanEvidence } from './runRecoveryPlanAvailability.js';
import type { IRunStartDispatchResolver } from './runStartDispatchResolver.js';

type SnapshotStalenessFallbackReason = 'query_not_wired' | 'query_failed';

interface SnapshotStalenessResolution {
  value: RunSnapshotStaleness;
  fallbackReason?: SnapshotStalenessFallbackReason;
}

interface RunPlanReader extends Partial<IStoredPlanRefReader>, Partial<IStoredPlanArtifactReader> {
  getPlanRecord(input: ScopedPlanId): Promise<PlanRecord | undefined>;
}

type CanonicalRunSnapshot = Awaited<ReturnType<IWorkflowEngine['getRunStatus']>>;
type ProviderView = Awaited<ReturnType<IRunEnrichmentService['getRunEnrichment']>>['providerView'];
type RunReadRef = Pick<RunMetadata, 'tenantId' | 'runId'>;
type PlanRecordMetadata = Pick<RunMetadata, 'tenantId' | 'projectId' | 'environmentId' | 'planId'>;

interface RunStatusResponseInput {
  readonly metadata: RunMetadata;
  readonly snapshot: CanonicalRunSnapshot;
  readonly snapshotStaleness: SnapshotStalenessResolution;
  readonly enriched: boolean;
  readonly providerView?: ProviderView;
}

export class GetRunStatusUseCase implements IGetRunStatusUseCase {
  public constructor(
    private readonly engine: IWorkflowEngine,
    private readonly runEnrichmentService: IRunEnrichmentService,
    private readonly stateStore: IRunStateStoreRead,
    private readonly stalenessReader?: IRunSnapshotStalenessReader,
    private readonly stalenessTelemetry?: IRunStatusStalenessTelemetry,
    private readonly planStore?: RunPlanReader,
    private readonly executionContextReader?: IRunExecutionContextReferenceReader,
    private readonly executionContextRequirementResolver?: IRunExecutionContextRequirementResolver,
    private readonly planIntegrityValidator?: IPlanIntegrityValidator,
    private readonly targetAdapterRegistry?: IStartRunTargetAdapterRegistry,
    private readonly startDispatchResolver?: IRunStartDispatchResolver,
    private readonly cancellationReceipts?: IRunCancellationReceiptStore,
    private readonly planExecutabilityValidator?: IPlanExecutabilityValidator
  ) {}

  public async execute(
    query: GetRunStatusQuery,
    context: AuthorizedQueryExecutionContext
  ): Promise<GetRunStatusResult> {
    const metadata = await this.stateStore.getRunMetadataByRunId(
      context.scope.tenantId.value,
      query.runId
    );
    if (!metadata) {
      throw new RunMetadataNotFoundError(query.runId);
    }

    const runReadRef = toRunReadRef(metadata);
    const runRef = runMetadataToEngineRunRef(metadata);
    const snapshotStalenessPromise = this.resolveSnapshotStaleness(runReadRef);
    if (query.enriched) {
      const [enrichment, snapshotStaleness] = await Promise.all([
        this.runEnrichmentService.getRunEnrichment(runRef),
        snapshotStalenessPromise,
      ]);
      return this.buildStatusResponse({
        metadata,
        snapshot: sanitizeCanonicalRunStatus(enrichment.canonical),
        snapshotStaleness,
        enriched: true,
        providerView: enrichment.providerView,
      });
    }

    const [statusResult, snapshotStaleness] = await Promise.all([
      this.engine.getRunStatus(runRef),
      snapshotStalenessPromise,
    ]);

    return this.buildStatusResponse({
      metadata,
      snapshot: sanitizeCanonicalRunStatus(statusResult),
      snapshotStaleness,
      enriched: query.enriched,
    });
  }

  private async buildStatusResponse(input: RunStatusResponseInput): Promise<GetRunStatusResult> {
    const { metadata, snapshot, snapshotStaleness } = input;
    const runReadRef = toRunReadRef(metadata);
    this.recordSnapshotStalenessTelemetry(snapshotStaleness, runReadRef);
    const recoveryPlan = await resolveRunRecoveryPlanEvidence(
      this.planStore,
      this.planIntegrityValidator,
      metadata,
      snapshot,
      {
        targetAdapterRegistry: this.targetAdapterRegistry,
        planExecutabilityValidator: this.planExecutabilityValidator,
      }
    );
    const [recoveryContextTrusted, startDispatch, cancellationAccepted, evidenceModel] =
      await Promise.all([
        resolveRunRecoveryContextTrust(
          this.executionContextReader,
          this.executionContextRequirementResolver,
          metadata,
          snapshot,
          recoveryPlan.planRef
        ),
        this.startDispatchResolver?.resolve(metadata, snapshot),
        this.resolveCancellationAccepted(metadata, snapshot),
        this.readEvidence(metadata, snapshot, runReadRef, recoveryPlan.planRef),
      ]);
    const operationalTruth = projectRunOperationalTruth({
      metadata,
      status: snapshot,
      evidence: evidenceModel,
      recoveryContextTrusted,
      recoveryPlanAvailable: recoveryPlan.available,
      recoveryAdapterAvailable: recoveryPlan.adapterAvailable,
      cancelDispatchConfirmed: startDispatch?.kind === 'confirmed' || snapshot.status !== 'PENDING',
      cancellationAccepted,
    });

    return {
      ...operationalTruth,
      enriched: input.enriched,
      snapshotStaleness: snapshotStaleness.value,
      ...(input.providerView === undefined ? {} : { providerView: input.providerView }),
      ...this.projectReadEvidence(evidenceModel),
    };
  }

  private async readEvidence(
    metadata: RunMetadata,
    snapshot: CanonicalRunSnapshot,
    runReadRef: RunReadRef,
    knownRef?: PlanRef
  ): Promise<RunReadEvidenceModel> {
    const [workflowSnapshot, planRecord] = await Promise.all([
      this.readWorkflowSnapshot(runReadRef),
      this.readPlanRecord(metadata),
    ]);
    const retained = projectRunPlanEvidence(planRecord);
    const { postgres } = retained;
    const needsEventHistory = this.shouldReadEvidenceEvents(
      snapshot.status,
      snapshot.execution,
      workflowSnapshot
    );
    const events =
      needsEventHistory || (postgres && needsPublicationEvents(snapshot.status, workflowSnapshot))
        ? await this.readRunEvents(runReadRef)
        : [];
    const publications = await this.readPublications(metadata, postgres, events, knownRef);
    return deriveRunReadEvidenceModel({
      snapshot,
      workflowSnapshot,
      events,
      retained,
      publications,
      planId: metadata.planId,
      runtimeAdapter: metadata.providerRef.provider,
      ...(planRecord === undefined ? {} : { planRecord }),
    });
  }

  private async readPublications(
    metadata: RunMetadata,
    plan: ReturnType<typeof projectRunPlanEvidence>['postgres'],
    events: readonly EventEnvelope[],
    knownRef?: PlanRef
  ): Promise<GetRunStatusResult['publications']> {
    if (!plan || events.length === 0) return undefined;
    const { tenantId, projectId, environmentId, planId } = metadata;
    const planRef =
      knownRef ??
      (await this.planStore?.getStoredPlanRef?.({ tenantId, projectId, environmentId, planId }));
    if (!planRef) return undefined;
    return confirmedPostgresPublications({ metadata, planRef }, plan.workloads, events);
  }

  private resolveCancellationAccepted(
    metadata: RunMetadata,
    snapshot: CanonicalRunSnapshot
  ): Promise<boolean> | boolean {
    if (
      this.cancellationReceipts === undefined ||
      !cancellationReceiptCanAffectAvailability(snapshot)
    ) {
      return false;
    }
    return this.cancellationReceipts.hasAccepted(toRunCancellationReceiptKey(metadata));
  }

  private projectReadEvidence(evidence: RunReadEvidenceModel) {
    return {
      ...(evidence.planSummary === undefined ? {} : { planSummary: evidence.planSummary }),
      ...(evidence.executor === undefined ? {} : { executor: evidence.executor }),
      ...(evidence.provenance === undefined ? {} : { provenance: evidence.provenance }),
      ...(evidence.modelSelection === undefined ? {} : { modelSelection: evidence.modelSelection }),
      ...(evidence.materialization === undefined
        ? {}
        : { materialization: evidence.materialization }),
      ...(evidence.publications === undefined ? {} : { publications: evidence.publications }),
      ...(evidence.diagnostics === undefined ? {} : { diagnostics: evidence.diagnostics }),
    };
  }

  private async readWorkflowSnapshot(runRef: RunReadRef): Promise<WorkflowSnapshot | null> {
    return this.stateStore.getSnapshot(runRef.tenantId, runRef.runId);
  }

  private async readRunEvents(runRef: RunReadRef): Promise<ReadonlyArray<EventEnvelope>> {
    return this.stateStore.listEvents(runRef.tenantId, runRef.runId);
  }

  private async readPlanRecord(metadata: PlanRecordMetadata): Promise<PlanRecord | undefined> {
    if (!this.planStore) {
      return undefined;
    }

    return this.planStore.getPlanRecord({
      tenantId: metadata.tenantId,
      projectId: metadata.projectId,
      environmentId: metadata.environmentId,
      planId: metadata.planId,
    });
  }

  private shouldReadEvidenceEvents(
    status: GetRunStatusResult['status'],
    execution: GetRunStatusResult['execution'],
    workflowSnapshot: WorkflowSnapshot | null
  ): boolean {
    if (workflowSnapshot === null) {
      return true;
    }

    if (status === 'RUNNING' || status === 'PAUSED') {
      return false;
    }

    if (status === 'FAILED') {
      const failure = execution?.failure;
      return !failure?.stepId || (!failure.reason && !failure.message);
    }

    if (status === 'COMPLETED') {
      return execution?.materialization === undefined;
    }

    return false;
  }

  private async resolveSnapshotStaleness(runRef: RunReadRef): Promise<SnapshotStalenessResolution> {
    if (!this.stalenessReader) {
      return {
        value: 'UNKNOWN',
        fallbackReason: 'query_not_wired',
      };
    }

    try {
      const isStale = await this.stalenessReader.isSnapshotStale(runRef.tenantId, runRef.runId);
      if (isStale === null) {
        return {
          value: 'UNKNOWN',
          fallbackReason: 'query_failed',
        };
      }

      return {
        value: isStale ? 'STALE' : 'FRESH',
      };
    } catch {
      return {
        value: 'UNKNOWN',
        fallbackReason: 'query_failed',
      };
    }
  }

  private recordSnapshotStalenessTelemetry(
    resolution: SnapshotStalenessResolution,
    runRef: RunReadRef
  ): void {
    if (resolution.fallbackReason) {
      this.stalenessTelemetry?.recordSnapshotStalenessFallback(
        resolution.fallbackReason,
        runRef.tenantId,
        runRef.runId
      );
    }

    this.stalenessTelemetry?.recordSnapshotStalenessResult(
      resolution.value,
      runRef.tenantId,
      runRef.runId
    );
  }
}

function needsPublicationEvents(
  status: GetRunStatusResult['status'],
  snapshot: WorkflowSnapshot | null
): boolean {
  if (status === 'COMPLETED' || status === 'FAILED' || status === 'CANCELLED') return true;
  if (status === 'PENDING') return false;
  return (
    snapshot !== null && Object.values(snapshot.steps).some((step) => step.status === 'COMPLETED')
  );
}

function toRunReadRef(metadata: RunReadRef): RunReadRef {
  return {
    tenantId: metadata.tenantId,
    runId: metadata.runId,
  };
}
