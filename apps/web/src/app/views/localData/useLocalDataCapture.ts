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

import type { ILocalDataPort } from '../../ports/localData';

export function useLocalDataCapture(
  port: ILocalDataPort,
  onPublished: (generation: LocalDataGenerationManifestV1) => void
) {
  const active = useRef<AbortController | null>(null);
  const [unconfirmed, setUnconfirmed] = useState<LocalDataCaptureCommandV1 | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  const operation = useCaptureMutation(port, active);
  const start = (input: LocalDataCaptureCommandV1, recover: boolean) => {
    if (active.current !== null || operation.isPending) return;
    setUnconfirmed(input);
    operation.mutate(
      { input, recover },
      {
        onSuccess: (generation) => {
          setUnconfirmed(null);
          onPublished(generation);
        },
      }
    );
  };
  return {
    busy: operation.isPending,
    error: operation.error,
    cancel: () => active.current?.abort(),
    recover: unconfirmed === null ? null : () => start(unconfirmed, true),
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
          localDatasetId: previous?.localDatasetId ?? createLocalDatasetIdV1(),
          expectedHeadGenerationId: previous?.generationId ?? null,
        },
        false
      ),
  };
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
        return recover
          ? await port.findCapture(input, controller.signal)
          : (await port.capture(input, controller.signal)).generation;
      } finally {
        active.current = null;
      }
    },
  });
}
