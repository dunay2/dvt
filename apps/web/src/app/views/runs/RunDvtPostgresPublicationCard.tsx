import type { DvtPostgresPublicationEvidence } from '@dvt/contracts';

import { publicationTargetRows } from '../../services/runs/publicationTargetRows';
import styles from './RunDetail.module.css';
import { Card } from '../../components/ui/card';
import { useRunStatesCopy } from './runStatesCopy';

export function RunDvtPostgresPublicationCard({
  evidence,
  locale,
}: Readonly<{
  evidence: DvtPostgresPublicationEvidence;
  locale: string;
}>) {
  const { copy } = useRunStatesCopy();
  const verified = evidence.publication.outcome === 'verified-existing';

  return (
    <Card data-slot="run-dvt-postgres-publication-card" className={styles.evidence}>
      <h3 className="text-sm font-semibold">{copy.dvtPublicationTitle}</h3>
      <div className="grid gap-3 text-sm md:grid-cols-2">
        <div>
          <span className="text-[var(--text-muted)]">{copy.dvtPublicationTargetLabel}</span>
          <div data-slot="run-dvt-publication-target" className="font-mono">
            {evidence.target.schema}.{evidence.target.relation}
          </div>
        </div>
        <div>
          <span className="text-[var(--text-muted)]">{copy.rowsWrittenLabel}</span>
          <div>{evidence.rowsWritten.toLocaleString(locale)}</div>
        </div>
        <div>
          <span className="text-[var(--text-muted)]">{copy.targetRowsLabel}</span>
          <div>{publicationTargetRows(evidence).toLocaleString(locale)}</div>
        </div>
        <div>
          <span className="text-[var(--text-muted)]">{copy.dvtPublicationOutcomeLabel}</span>
          <div>{copy.dvtPublicationOutcomeLabels[evidence.publication.outcome]}</div>
        </div>
        <div>
          <span className="text-[var(--text-muted)]">
            {verified ? copy.verifiedLabel : copy.publishedLabel}
          </span>
          <div>{new Date(evidence.completedAt).toLocaleString(locale)}</div>
        </div>
        <div className="md:col-span-2">
          <span className="text-[var(--text-muted)]">{copy.executablePlanShaLabel}</span>
          <div data-slot="run-dvt-publication-plan-sha" className="break-all font-mono text-xs">
            {evidence.plan.sha256}
          </div>
        </div>
        <div className="md:col-span-2">
          <span className="text-[var(--text-muted)]">{copy.dvtPublicationTokenLabel}</span>
          <div data-slot="run-dvt-publication-token" className="break-all font-mono text-xs">
            {evidence.publication.token}
          </div>
        </div>
      </div>
    </Card>
  );
}
