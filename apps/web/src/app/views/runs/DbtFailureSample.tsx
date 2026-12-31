/** Mount the protected sample only when explicitly requested in this diagnostic. */
import type { DbtStepEvidence } from '@dvt/contracts';
import { useState } from 'react';
import { Button } from '../../components/ui/button';
import { useDbtFailureSample } from '../../queries/dbtStepEvidenceQuery';
import type { RunEvent } from '../../types/engine';
import type { DbtEvidenceCopy } from './dbtStepEvidenceCopy';

type SampleProps = Readonly<{ event: RunEvent; digest: string; copy: DbtEvidenceCopy }>;
function SampleRows({
  event,
  digest,
  invocationId,
  copy,
}: SampleProps & Readonly<{ invocationId: string }>): JSX.Element {
  const query = useDbtFailureSample(event, digest, invocationId);
  if (query?.isPending) return <p role="status">{copy.readingRows}</p>;
  if (!query?.data) return <p role="alert">{copy.sampleUnavailable}</p>;
  const { columns, rows, truncated } = query.data;
  return (
    <div className="min-w-0 overflow-auto rounded border">
      <table className="w-full text-left text-xs" data-slot="dbt-failure-sample">
        <caption className="p-2 text-left font-semibold">{copy.sample}</caption>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column} scope="col" className="border-y bg-muted p-2">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={invocationId + '-' + index} className="even:bg-muted/40">
              {row.map((value, i) => (
                <td key={columns[i]} className="whitespace-nowrap p-2 font-mono">
                  {value === null ? 'NULL' : String(value)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {truncated && <p className="p-2 text-xs text-muted-foreground">{copy.moreRows}</p>}
    </div>
  );
}
export function DbtFailureSample({
  evidence,
  ...props
}: SampleProps & Readonly<{ evidence: DbtStepEvidence }>): JSX.Element | null {
  const [visible, setVisible] = useState(false);
  const { invocationId } = evidence.observations;
  if (evidence.failureSampleAvailable === undefined) return null;
  if (!evidence.failureSampleAvailable || !invocationId)
    return <p role="status">{props.copy.sampleUnavailable}</p>;
  if (visible) return <SampleRows {...props} invocationId={invocationId} />;
  return (
    <Button
      type="button"
      className="self-start"
      size="sm"
      variant="outline"
      data-slot="open-dbt-failure-sample"
      onClick={() => setVisible(true)}
    >
      {props.copy.viewSample}
    </Button>
  );
}
