/** Preview the exact candidate before handing it to the guarded import command. */
import { Button } from '../../../components/ui/button';
import { useState } from 'react';
import type { FieldChange } from './modelVersionDiff';
import { projectPath } from './modelVersionTargets';
import type { VersionCopy } from './modelVersionCopy';
import type { ModelVersionsState, ReviewTarget } from './useModelVersions';
import { ArchivedViews } from './ArchivedViews';
import styles from './ModelVersions.module.css';

type Props = Readonly<{ copy: VersionCopy; target: ReviewTarget; version: ModelVersionsState }>;
function comparisonLabel({ copy, target, version }: Props, changed: boolean) {
  if (target.path === projectPath) return changed ? copy.different : copy.equal;
  if (version.latest !== version.revision) return copy.compare;
  return changed ? copy.changed : copy.clean;
}
export function VersionComparison(props: Props) {
  const { version, copy } = props;
  const { review, revision, prepared } = version;
  if (version.version.isError) return <p role="alert">{copy.unavailable}</p>;
  if (review === null) return <p role="alert">{copy.invalid}</p>;
  if (!review || !revision) return version.version.isFetching ? <p>{copy.loading}</p> : null;
  const short = revision.slice(0, 8);
  return (
    <section className={styles.review}>
      <strong>
        {prepared ? copy.review : comparisonLabel(props, review.changed)} · {short}
      </strong>
      {review.changed && <FieldComparison key={revision} fields={review.fields} copy={copy} />}
      {prepared ? <Confirmation {...props} /> : <ReviewActions {...props} />}
    </section>
  );
}
function ReviewActions({ copy, version, target }: Props) {
  const { review, status } = version;
  if (!review) return null;
  return (
    <>
      {target.apply && review.changed && (
        <Button disabled={status.busy || !target.durable} onClick={version.prepare}>
          {copy.prepare}
        </Button>
      )}
      {target.writable && Object.keys(review.views).length > 0 && (
        <ArchivedViews key={version.revision} views={review.views} copy={copy} />
      )}
    </>
  );
}
function Confirmation({ copy, version, target }: Props) {
  return (
    <>
      <p role="status">
        {version.ready ? (target.path === projectPath ? copy.all : copy.one) : copy.conflict}
      </p>
      <div className={styles.line}>
        <Button variant="ghost" onClick={version.discard}>
          {copy.cancel}
        </Button>
        <Button disabled={!version.ready || !target.apply} onClick={version.confirm}>
          {copy.apply}
        </Button>
      </div>
    </>
  );
}

function FieldComparison({ fields, copy }: Readonly<{ fields: FieldChange[]; copy: VersionCopy }>) {
  const [limit, setLimit] = useState(40);
  return (
    <div className={styles.diff} role="region" aria-label={copy.compare}>
      {fields.slice(0, limit).map((field) => (
        <div key={field.path}>
          <code>{field.path}</code>
          <dl>
            <dt>{copy.current}</dt>
            <dd>{field.current}</dd>
            <dt>Git</dt>
            <dd>{field.incoming}</dd>
          </dl>
        </div>
      ))}
      {fields.length > limit && (
        <Button variant="ghost" onClick={() => setLimit((size) => size + 40)}>
          {copy.more}
        </Button>
      )}
    </div>
  );
}
