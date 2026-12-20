/** Owned concern: open a native diagnostic from its existing terminal event. */
import { Button } from '../../components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '../../components/ui/dialog';
import { useDbtStepEvidence } from '../../queries/dbtStepEvidenceQuery';
import type { ApplicationLanguage } from '../../stores/applicationLanguageStore';
import type { RunEvent } from '../../types/engine';
import { dbtEvidenceCopy, type DbtEvidenceCopy } from './dbtStepEvidenceCopy';
import { DbtFailureSample } from './DbtFailureSample';
import { DbtEvidenceReport } from './DbtEvidenceReport';

function Diagnostic({
  event,
  digest,
  copy,
}: Readonly<{ event: RunEvent; digest: string; copy: DbtEvidenceCopy }>): JSX.Element {
  const query = useDbtStepEvidence(event, digest);
  if (query?.isPending) return <p role="status">{copy.loading}</p>;
  if (!query?.data) return <p role="alert">{copy.unavailable}</p>;
  return (
    <DbtEvidenceReport digest={digest} evidence={query.data} copy={copy}>
      <DbtFailureSample
        key={digest}
        event={event}
        digest={digest}
        evidence={query.data}
        copy={copy}
      />
    </DbtEvidenceReport>
  );
}

export function DbtStepEvidenceDialog({
  event,
  digest,
  language,
}: Readonly<{
  event: RunEvent;
  digest: string | null;
  language: ApplicationLanguage;
}>): JSX.Element {
  const copy = dbtEvidenceCopy[language];
  if (!digest) return <p className="text-xs text-muted-foreground">{copy.unavailable}</p>;
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="mt-1"
          data-slot="open-dbt-evidence"
        >
          {copy.trigger}
        </Button>
      </DialogTrigger>
      <DialogContent closeLabel={copy.close} className="max-h-[85vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{copy.title}</DialogTitle>
          <DialogDescription className="break-all font-mono">{event.stepId}</DialogDescription>
        </DialogHeader>
        <Diagnostic event={event} digest={digest} copy={copy} />
      </DialogContent>
    </Dialog>
  );
}
