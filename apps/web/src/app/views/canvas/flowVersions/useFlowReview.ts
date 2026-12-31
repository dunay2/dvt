/** Hold the inspected Git content independently from active editor selection and API refreshes. */
import { useMemo, useState } from 'react';
import { nativeFlowPath, readFlowDocument } from '@dvt/contracts';

import { useNativeHistory } from '../modelVersions/useNativeVersions';
import type { VersionSession } from './useFlowVersion';

function reviewContent(
  content: string | undefined,
  scope: ReturnType<typeof useNativeHistory>['scope'],
  revision: string | undefined,
  path: string
) {
  if (content === undefined || !revision) return undefined;
  try {
    return { flow: readFlowDocument(content, scope, path), sha: revision };
  } catch {
    return null;
  }
}

export function useReviewFlow(session: VersionSession) {
  const { props, status, base } = session;
  const { flowId } = props.intent;
  const path = nativeFlowPath(flowId);
  const history = useNativeHistory(path);
  const { version, scope, revision } = history;
  const content = version.data?.content;
  const available = useMemo(
    () => reviewContent(content, scope, revision, path),
    [content, scope, revision, path]
  );
  const [review, open] = useState<NonNullable<typeof available>>();
  const [confirming, confirm] = useState(false);
  const restore = () =>
    status.perform(async () => {
      if (!review) return;
      if (!confirming || !base) return;
      const saved = await session.persist({
        kind: 'restore',
        flowId,
        revision: base,
        flow: review.flow,
      });
      if (!saved) return;
      status.setMessage('restored');
      props.onRestored(flowId, saved);
    });
  return { history, available, review, confirming, confirm, open, restore };
}
