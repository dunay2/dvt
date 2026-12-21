/** Owned concern: present persisted authoring and step-artifact provenance. */
import type { RunGitArtifactRef } from '@dvt/contracts';
import { deriveExecutionProvenance } from '../../services/runs/runExecutionProvenance';
import { Badge } from '../../components/ui/badge';
import styles from './RunDetail.module.css';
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

type AuthoringArtifact = Readonly<RunGitArtifactRef & { title: string }>;

function formatByteSize(sizeBytes: number): string {
  if (sizeBytes < 1024) {
    return `${sizeBytes} B`;
  }

  if (sizeBytes < 1024 * 1024) {
    return `${(sizeBytes / 1024).toFixed(1)} KB`;
  }

  return `${(sizeBytes / (1024 * 1024)).toFixed(1)} MB`;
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
    <div key={`${artifact.title}-${artifact.repo}-${artifact.path}`} className={styles.artifact}>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <Badge variant="outline">{artifact.title}</Badge>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="md:col-span-2">
          <span className="text-[var(--text-muted)]">{copy.artifactRepoPathLabel}</span>
          <div className="break-all font-mono text-xs">
            {artifact.repo}:{artifact.path}
          </div>
        </div>
        {artifact.ref ? (
          <div>
            <span className="text-[var(--text-muted)]">{copy.artifactGitRefLabel}</span>
            <div className="break-all font-mono text-xs">{artifact.ref}</div>
          </div>
        ) : null}
        {artifact.commitSha ? (
          <div>
            <span className="text-[var(--text-muted)]">{copy.artifactCommitShaLabel}</span>
            <div className="break-all font-mono text-xs">{artifact.commitSha}</div>
          </div>
        ) : null}
        {artifact.contentSha256 ? (
          <div className="md:col-span-2">
            <span className="text-[var(--text-muted)]">{copy.artifactContentShaLabel}</span>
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
  const fileRevision = planProvenance?.authoring?.dbtProjectContentSetSha256;
  const authoringArtifacts = deriveAuthoringArtifacts(
    workspace,
    copy.graphArtifactTitle,
    copy.sqlArtifactTitle
  );
  return (
    <Card data-slot="run-plan-provenance-card" className={styles.evidence}>
      <h3 className="text-sm font-semibold">{copy.planProvenanceTitle}</h3>
      {planProvenance ? (
        <div className="space-y-4 text-sm">
          <div className="grid gap-3 md:grid-cols-2">
            <div className="min-w-0">
              <span className="text-[var(--text-muted)]">{copy.planRecordLabel}</span>
              <div data-slot="run-plan-record-value" className="break-all font-mono text-xs">
                {planProvenance.persistedPlan.planRecordId}
              </div>
            </div>
            <div>
              <span className="text-[var(--text-muted)]">{copy.planVersionLabel}</span>
              <div>{planProvenance.persistedPlan.planVersion}</div>
            </div>
            <div className="md:col-span-2">
              <span className="text-[var(--text-muted)]">{copy.planSourceRefLabel}</span>
              <div className="break-all font-mono text-xs">
                {planProvenance.persistedPlan.sourceRef}
              </div>
            </div>
            <div className="md:col-span-2">
              <span className="text-[var(--text-muted)]">{copy.canonicalPlanShaLabel}</span>
              <div className="break-all font-mono text-xs">
                {planProvenance.persistedPlan.canonicalPlanSha256}
              </div>
            </div>
          </div>

          {fileRevision ? (
            <div className="min-w-0">
              <span className="text-[var(--text-muted)]">{copy.dbtProjectFilesShaLabel}</span>
              <div data-slot="run-dbt-file-revision" className="break-all font-mono text-xs">
                {fileRevision}
              </div>
            </div>
          ) : null}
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
        <p className="text-sm text-[var(--text-muted)]">{copy.noPlanProvenance}</p>
      )}
    </Card>
  );
}

function RunExecutionProvenance({ workspace }: Readonly<{ workspace: RunWorkspaceViewModel }>) {
  const { copy, language: locale } = useRunStatesCopy();
  const {
    provenance: executionProvenance,
    conflict,
    missing,
  } = deriveExecutionProvenance(workspace.runId, workspace.timeline.events);
  return (
    <Card data-slot="run-execution-provenance-card" className={styles.evidence}>
      <h3 className="text-sm font-semibold">{copy.provenanceTitle}</h3>
      {conflict ? <p role="alert">{copy.provenanceConflict}</p> : null}
      {!conflict && (missing || executionProvenance.length === 0) ? (
        <p className="text-sm text-[var(--text-muted)]">{copy.noProvenanceEvidence}</p>
      ) : null}
      {executionProvenance.length > 0 ? (
        <div className="space-y-3">
          {executionProvenance.map((artifact) => (
            <div
              key={`${artifact.stepId}-${artifact.storageUri}-${artifact.sha256}`}
              className={styles.artifact}
            >
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <Badge variant="outline">{copy.stepLabel.replace(':', '')}</Badge>
                <span className="font-mono text-xs">{artifact.stepId}</span>
                <Badge variant="outline">{artifact.artifactKind}</Badge>
                <span className="text-xs text-[var(--text-muted)]">
                  {new Date(artifact.emittedAt).toLocaleString(locale)}
                </span>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                <div>
                  <span className="text-[var(--text-muted)]">{copy.artifactKindLabel}</span>
                  <div>{artifact.artifactKind}</div>
                </div>
                <div>
                  <span className="text-[var(--text-muted)]">{copy.artifactSizeLabel}</span>
                  <div>{formatByteSize(artifact.sizeBytes)}</div>
                </div>
                <div className="md:col-span-2">
                  <span className="text-[var(--text-muted)]">{copy.artifactUriLabel}</span>
                  <div className="break-all font-mono text-xs">{artifact.storageUri}</div>
                </div>
                <div className="md:col-span-2">
                  <span className="text-[var(--text-muted)]">{copy.artifactShaLabel}</span>
                  <div className="break-all font-mono text-xs">{artifact.sha256}</div>
                </div>
                {artifact.encoding ? (
                  <div>
                    <span className="text-[var(--text-muted)]">{copy.artifactEncodingLabel}</span>
                    <div>{artifact.encoding}</div>
                  </div>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </Card>
  );
}
