/** Owned concern: present persisted authoring and step-artifact provenance. */
import { Badge } from '../../components/ui/badge';
import { Card } from '../../components/ui/card';
import type { RunWorkspaceViewModel } from '../../services/runs/runWorkspaceModel';
import { useRunStatesCopy } from './runStatesCopy';

export function RunProvenancePanels({
  workspace,
}: Readonly<{ workspace: RunWorkspaceViewModel }>): JSX.Element {
  return (
    <>
      <RunPlanProvenance workspace={workspace} />
      <RunExecutionProvenance workspace={workspace} />
    </>
  );
}

type ProvenanceArtifact = {
  stepId: string;
  emittedAt: string;
  artifactKind: string;
  storageUri: string;
  sha256: string;
  sizeBytes: number;
  encoding?: string;
};

type AuthoringArtifact = {
  title: string;
  repo: string;
  path: string;
  ref?: string;
  commitSha?: string;
  contentSha256?: string;
};

function formatByteSize(sizeBytes: number): string {
  if (sizeBytes < 1024) {
    return `${sizeBytes} B`;
  }

  if (sizeBytes < 1024 * 1024) {
    return `${(sizeBytes / 1024).toFixed(1)} KB`;
  }

  return `${(sizeBytes / (1024 * 1024)).toFixed(1)} MB`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object';
}

function readArtifactFields(
  value: unknown
): Omit<ProvenanceArtifact, 'stepId' | 'emittedAt' | 'artifactKind'> | null {
  if (!isRecord(value)) {
    return null;
  }

  const storageUri = value.storageUri;
  const sha256 = value.sha256;
  const sizeBytes = value.sizeBytes;
  const encoding = value.encoding;

  if (typeof storageUri !== 'string') return null;
  if (typeof sha256 !== 'string') return null;
  if (typeof sizeBytes !== 'number') return null;
  if (!Number.isFinite(sizeBytes)) return null;

  return {
    storageUri,
    sha256,
    sizeBytes,
    ...(typeof encoding === 'string' ? { encoding } : {}),
  };
}

function deriveExecutionProvenance(workspace: RunWorkspaceViewModel): ProvenanceArtifact[] {
  const seen = new Set<string>();
  const provenance: ProvenanceArtifact[] = [];

  for (const event of workspace.timeline.events) {
    const artifact = readStepArtifact(event);
    if (artifact == null) continue;

    const dedupeKey = `${artifact.stepId}|${artifact.storageUri}|${artifact.sha256}`;
    if (seen.has(dedupeKey)) {
      continue;
    }
    seen.add(dedupeKey);

    provenance.push(artifact);
  }

  return provenance;
}

function deriveAuthoringArtifacts(
  workspace: RunWorkspaceViewModel,
  graphArtifactTitle: string,
  sqlArtifactTitle: string
): AuthoringArtifact[] {
  const authoring = workspace.snapshot.provenance?.authoring;
  const artifacts: AuthoringArtifact[] = [];

  if (authoring?.graphArtifact) {
    artifacts.push({
      title: graphArtifactTitle,
      ...authoring.graphArtifact,
    });
  }

  if (authoring?.sqlArtifact) {
    artifacts.push({
      title: sqlArtifactTitle,
      ...authoring.sqlArtifact,
    });
  }

  return artifacts;
}

function RunAuthoringArtifact({ artifact }: Readonly<{ artifact: AuthoringArtifact }>) {
  const { copy } = useRunStatesCopy();
  return (
    <div
      key={`${artifact.title}-${artifact.repo}-${artifact.path}`}
      className="rounded border border-slate-700 bg-slate-950 p-3"
    >
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <Badge variant="outline">{artifact.title}</Badge>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="md:col-span-2">
          <span className="text-slate-400">{copy.artifactRepoPathLabel}</span>
          <div className="break-all font-mono text-xs">
            {artifact.repo}:{artifact.path}
          </div>
        </div>
        {artifact.ref ? (
          <div>
            <span className="text-slate-400">{copy.artifactGitRefLabel}</span>
            <div className="break-all font-mono text-xs">{artifact.ref}</div>
          </div>
        ) : null}
        {artifact.commitSha ? (
          <div>
            <span className="text-slate-400">{copy.artifactCommitShaLabel}</span>
            <div className="break-all font-mono text-xs">{artifact.commitSha}</div>
          </div>
        ) : null}
        {artifact.contentSha256 ? (
          <div className="md:col-span-2">
            <span className="text-slate-400">{copy.artifactContentShaLabel}</span>
            <div className="break-all font-mono text-xs">{artifact.contentSha256}</div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function RunPlanProvenance({ workspace }: Readonly<{ workspace: RunWorkspaceViewModel }>) {
  const { copy } = useRunStatesCopy();
  const planProvenance = workspace.snapshot.provenance;
  const authoringArtifacts = deriveAuthoringArtifacts(
    workspace,
    copy.graphArtifactTitle,
    copy.sqlArtifactTitle
  );
  return (
    <Card data-slot="run-plan-provenance-card" className="border-slate-700 bg-slate-900 p-5">
      <h3 className="mb-3 text-sm font-semibold">{copy.planProvenanceTitle}</h3>
      {planProvenance ? (
        <div className="space-y-4 text-sm text-slate-300">
          <div className="grid gap-3 md:grid-cols-2">
            <div className="min-w-0">
              <span className="text-slate-400">{copy.planRecordLabel}</span>
              <div data-slot="run-plan-record-value" className="break-all font-mono text-xs">
                {planProvenance.persistedPlan.planRecordId}
              </div>
            </div>
            <div>
              <span className="text-slate-400">{copy.planVersionLabel}</span>
              <div>{planProvenance.persistedPlan.planVersion}</div>
            </div>
            <div className="md:col-span-2">
              <span className="text-slate-400">{copy.planSourceRefLabel}</span>
              <div className="break-all font-mono text-xs">
                {planProvenance.persistedPlan.sourceRef}
              </div>
            </div>
            <div className="md:col-span-2">
              <span className="text-slate-400">{copy.canonicalPlanShaLabel}</span>
              <div className="break-all font-mono text-xs">
                {planProvenance.persistedPlan.canonicalPlanSha256}
              </div>
            </div>
          </div>

          {authoringArtifacts.length > 0 ? (
            <div className="space-y-3">
              {authoringArtifacts.map((artifact) => (
                <RunAuthoringArtifact
                  key={`${artifact.title}-${artifact.repo}-${artifact.path}`}
                  artifact={artifact}
                />
              ))}
            </div>
          ) : null}
        </div>
      ) : (
        <p className="text-sm text-slate-400">{copy.noPlanProvenance}</p>
      )}
    </Card>
  );
}

function RunExecutionProvenance({ workspace }: Readonly<{ workspace: RunWorkspaceViewModel }>) {
  const { copy, language: locale } = useRunStatesCopy();
  const executionProvenance = deriveExecutionProvenance(workspace);
  return (
    <Card data-slot="run-execution-provenance-card" className="border-slate-700 bg-slate-900 p-5">
      <h3 className="mb-3 text-sm font-semibold">{copy.provenanceTitle}</h3>
      {executionProvenance.length > 0 ? (
        <div className="space-y-3">
          {executionProvenance.map((artifact) => (
            <div
              key={`${artifact.stepId}-${artifact.storageUri}-${artifact.sha256}`}
              className="rounded border border-slate-700 bg-slate-950 p-3 text-sm text-slate-300"
            >
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <Badge variant="outline">{copy.stepLabel.replace(':', '')}</Badge>
                <span className="font-mono text-xs">{artifact.stepId}</span>
                <Badge variant="outline">{artifact.artifactKind}</Badge>
                <span className="text-xs text-slate-400">
                  {new Date(artifact.emittedAt).toLocaleString(locale)}
                </span>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                <div>
                  <span className="text-slate-400">{copy.artifactKindLabel}</span>
                  <div>{artifact.artifactKind}</div>
                </div>
                <div>
                  <span className="text-slate-400">{copy.artifactSizeLabel}</span>
                  <div>{formatByteSize(artifact.sizeBytes)}</div>
                </div>
                <div className="md:col-span-2">
                  <span className="text-slate-400">{copy.artifactUriLabel}</span>
                  <div className="break-all font-mono text-xs">{artifact.storageUri}</div>
                </div>
                <div className="md:col-span-2">
                  <span className="text-slate-400">{copy.artifactShaLabel}</span>
                  <div className="break-all font-mono text-xs">{artifact.sha256}</div>
                </div>
                {artifact.encoding ? (
                  <div>
                    <span className="text-slate-400">{copy.artifactEncodingLabel}</span>
                    <div>{artifact.encoding}</div>
                  </div>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-sm text-slate-400">{copy.noProvenanceEvidence}</p>
      )}
    </Card>
  );
}

function readStepArtifact(
  event: RunWorkspaceViewModel['timeline']['events'][number]
): ProvenanceArtifact | null {
  if (event.eventType !== 'StepStarted') return null;
  if (!event.stepId) return null;
  if (!isRecord(event.payload)) return null;
  const payload = event.payload.stepArtifactRef;
  if (!isRecord(payload)) return null;
  const fields = readArtifactFields(payload);
  if (!fields) return null;
  if (typeof payload.artifactKind !== 'string') return null;
  return {
    stepId: event.stepId,
    emittedAt: event.emittedAt,
    artifactKind: payload.artifactKind,
    ...fields,
  };
}
