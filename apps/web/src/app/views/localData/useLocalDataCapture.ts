/** Own capture cancellation and exact receipt recovery for the active environment. */
import {
  createLocalDataCaptureIdV1,
  createLocalDatasetIdV1,
  type ConnectedSourceRef,
  type LocalDataAcquisitionPolicyV1,
  type LocalDataCaptureCommandV1,
  type LocalDataGenerationManifestV1,
} from '@dvt/contracts';
import { useMutation } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';

import { sameSource } from './localDataChoice';
import { LocalDataQueryError, type ILocalDataPort } from '../../ports/localData';

export function useLocalDataCapture(
  port: ILocalDataPort,
  onPublished: (generation: LocalDataGenerationManifestV1) => void
) {
  const active = useRef<AbortController | null>(null);
  const [startedAt, setStartedAt] = useState(0);
  const [attempt, setAttempt] = useState<LocalDataCaptureCommandV1 | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  const operation = useCaptureMutation(port, active);
  const start = (input: LocalDataCaptureCommandV1, recover: boolean) => {
    if (active.current !== null || operation.isPending) return;
    setStartedAt((previous) => (recover ? previous : Date.now()));
    setAttempt(input);
    operation.mutate(
      { input, recover },
      {
        onSuccess: (generation) => {
          setAttempt(null);
          onPublished(generation);
        },
      }
    );
  };
  return {
    busy: operation.isPending,
    error: operation.error,
    cancel: () => active.current?.abort(),
    attempt,
    startedAt,
    checking: operation.variables?.recover,
    recover: recoveryAction(attempt, operation, start),
    capture: (
      sourceRef: ConnectedSourceRef,
      policy: LocalDataAcquisitionPolicyV1,
      previous?: LocalDataGenerationManifestV1
    ) =>
      start(
        {
          sourceRef,
          policy,
          captureId: createLocalDataCaptureIdV1(),
          ...captureTarget(previous),
        },
        false
      ),
  };
}

function recoveryAction(
  attempt: LocalDataCaptureCommandV1 | null,
  operation: ReturnType<typeof useCaptureMutation>,
  start: (input: LocalDataCaptureCommandV1, recover: boolean) => void
) {
  return attempt && canRecover(operation.error, operation.variables?.recover)
    ? () => start(attempt, true)
    : null;
}

function canRecover(error: unknown, recovering = false) {
  if (!error) return false;
  if (!(error instanceof LocalDataQueryError)) return true;
  return (
    ['unavailable', 'storage', 'transport'].includes(error.reason) ||
    (recovering && error.reason === 'not-found')
  );
}

function useCaptureMutation(port: ILocalDataPort, active: { current: AbortController | null }) {
  return useMutation({
    mutationFn: async ({
      input,
      recover,
    }: {
      input: LocalDataCaptureCommandV1;
      recover: boolean;
    }) => {
      const controller = new AbortController();
      active.current = controller;
      try {
        const generation = recover
          ? await port.findCapture(input, controller.signal)
          : (await port.capture(input, controller.signal)).generation;
        if (!sameSource(generation.request.sourceRef, input.sourceRef))
          throw new LocalDataQueryError('stale');
        return generation;
      } finally {
        active.current = null;
      }
    },
  });
}

function captureTarget(previous?: LocalDataGenerationManifestV1) {
  return {
    localDatasetId: previous?.localDatasetId ?? createLocalDatasetIdV1(),
    expectedHeadGenerationId: previous?.generationId ?? null,
  };
}
