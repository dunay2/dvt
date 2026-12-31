/**
 * Owned concern: retain only a current, server-authorized Transform SQL query result.
 * Reason: Code and Model Output share request currentness without sharing selection state.
 * Corner invariant: an obsolete completion cannot cross graph, Canvas, scope or port identity.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { TransformSqlProjectionResponse } from '@dvt/contracts';
import {
  bindCanvasPlans,
  projectDvtSubstraitTransformOutputToPostgresSql,
  type DvtSubstraitTransformOutputProjectionArgs,
} from './canvasDvtSubstraitOutputProjection';

type DerivedSqlState =
  | Readonly<{ status: 'idle' }>
  | Readonly<{ status: 'loading' | 'error'; input: DvtSubstraitTransformOutputProjectionArgs }>
  | Readonly<{
      status: 'ready';
      result: TransformSqlProjectionResponse;
      plans: ReturnType<typeof bindCanvasPlans>;
      input: DvtSubstraitTransformOutputProjectionArgs;
    }>;

export function useCanvasTransformSqlOutput({
  transformNode,
  nodes,
  edges,
  codeProjection,
  relationId,
}: DvtSubstraitTransformOutputProjectionArgs) {
  const [state, setState] = useState<DerivedSqlState>({ status: 'idle' });
  const requestId = useRef(0);
  const input = useMemo(
    () => ({
      transformNode,
      nodes,
      edges,
      codeProjection,
      ...(relationId === undefined ? {} : { relationId }),
    }),
    [transformNode, nodes, edges, codeProjection, relationId]
  );
  const isCurrent = state.status !== 'idle' && state.input === input;

  useEffect(
    () => () => {
      requestId.current += 1;
    },
    [input]
  );

  const request = useCallback((): void => {
    const currentRequestId = ++requestId.current;
    setState({ status: 'loading', input });
    void projectDvtSubstraitTransformOutputToPostgresSql({
      ...input,
      presentation: 'readable',
    }).then(
      (result) => {
        if (requestId.current === currentRequestId)
          setState({
            status: 'ready',
            result,
            input,
            plans: bindCanvasPlans(
              input.codeProjection?.query.plans,
              result,
              input.codeProjection?.query.experiments
            ),
          });
      },
      () => {
        if (requestId.current === currentRequestId) setState({ status: 'error', input });
      }
    );
  }, [input]);

  return { state, isCurrent, request };
}
