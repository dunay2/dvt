/** Coordinate a single, explicit publication. Leave SQL generation and file authority at the server. */
import {
  canvasPostgresPlanSubject,
  GraphDbtNativeNameSchema,
  nativeDbtArtifactPaths,
  type TransformSqlProjectionResponse,
} from '@dvt/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { normalizeDbtIdentifier } from '../../plugins/dbt/dbtIdentifier';
import { GraphDbtPublicationError } from '../../ports/graphDbtWorkspaceArtifactPublication';
import { queryKeys } from '../../queries/queryKeys';
import { useWorkspaceQueryContext } from '../../queries/workspaceQueries';
import { useGraphDbtWorkspaceArtifactPublicationCommandPort } from '../../services/AppServicesContext';

function publicationInput(result: TransformSqlProjectionResponse, name: string) {
  if (result.relationId != null) throw new GraphDbtPublicationError('unsupported');
  const {
    canvasId,
    transformNodeId,
    draftRevision,
    semanticPlanSha256,
    sqlSha256,
    provenanceSha256,
  } = canvasPostgresPlanSubject(result);
  return {
    nativeModel: {
      name,
      canvasId,
      transformNodeId,
      draftRevision,
      semanticPlanSha256,
      sqlSha256,
      provenanceSha256,
    },
  };
}

export function useCanvasDbtPublication(
  result: TransformSqlProjectionResponse,
  modelName: string | undefined
) {
  const [name, setName] = useState(() => normalizeDbtIdentifier(modelName, 'model'));
  const parsed = GraphDbtNativeNameSchema.safeParse(name);
  const paths = parsed.success ? Object.values(nativeDbtArtifactPaths(parsed.data)) : [];
  const port = useGraphDbtWorkspaceArtifactPublicationCommandPort();
  const { scope, layoutKey } = useWorkspaceQueryContext();
  const cache = useQueryClient();
  const action = useMutation({
    retry: false,
    mutationFn: (identifier: string) =>
      port.publish({ ...publicationInput(result, identifier), scope }),
    onSuccess: async (receipt) => {
      if (receipt.kind !== 'applied') return;
      const keys = queryKeys.workspace.forLayout(layoutKey);
      const targets = [
        keys.fileTree(),
        keys.dbtGitStatus('dbt_project.yml'),
        ...paths.map((path) => keys.fileContent(path)),
        ...['', 'models', 'models/' + name].map((directory) =>
          queryKeys.workspace.directory({ ...scope, directory })
        ),
      ];
      await Promise.all(targets.map((queryKey) => cache.invalidateQueries({ queryKey })));
    },
  });
  const receipt = action.data;
  const problem =
    action.error instanceof GraphDbtPublicationError ? action.error.reason : 'unavailable';
  const failure = action.isError ? problem : undefined;
  const saved = receipt?.kind === 'applied';
  const locked = action.isPending || saved;
  const canSubmit = parsed.success && !locked && failure !== 'stale';
  return {
    name,
    locked,
    canSubmit,
    paths,
    saved,
    pending: action.isPending,
    failure,
    receipt,
    change: (value: string) => {
      if (failure !== 'stale') action.reset();
      setName(value);
    },
    submit: () => {
      if (canSubmit) action.mutate(name);
    },
  };
}
