/** Enforce scoped transport and response identity for the Model SQL query family. */
import {
  ModelSqlTargetSchema,
  ModelSqlContextResponseSchema,
  ModelSqlCompilationRequestSchema,
  ModelSqlCompilationResponseSchema,
  TransformSqlDraftDataSampleRequestSchema,
  TransformSqlDraftDataSampleResponseSchema,
  type ModelSqlTarget,
  type ModelSqlCompilationResponse,
  type TransformSqlDraftDataSampleResponse,
  type ModelSqlCompilationRequest,
  type TransformSqlDraftDataSampleRequest,
} from '@dvt/contracts';
import type { z } from 'zod';
import { sha256HexUtf8 } from '@dvt/crypto';

import {
  CanvasModelSqlQueryError,
  type ICanvasModelSqlQueryPort,
} from '../../ports/canvasModelSql';
import type { FrontendOperabilitySink } from '../../ports/frontendOperability';
import { type ApiClient } from '../api/createApiClient';
import {
  createContractFailureEvent,
  recordFrontendOperabilityEvent,
} from '../operability/frontendOperabilityRecorder';
import { modelSqlQueryFailure } from './modelSqlQueryFailure';
import { readWorkspaceGraphDraftScope } from '../workspace/workspaceGraphDraftHttp';

const endpoint = (target: ModelSqlTarget, leaf: string) => {
  const scope = readWorkspaceGraphDraftScope();
  return `/workspace/graph/canvases/${encodeURIComponent(target.canvasId)}/transforms/${encodeURIComponent(target.transformNodeId)}/${leaf}?${new URLSearchParams(scope)}`;
};
const targetMatches = (expected: ModelSqlTarget, actual: ModelSqlTarget) =>
  expected.canvasId === actual.canvasId && expected.transformNodeId === actual.transformNodeId;
const bufferMatches = (
  input: ModelSqlCompilationRequest,
  actual: Readonly<{ contextSha256: string; sqlSha256: string }>
) => input.contextSha256 === actual.contextSha256 && sha256HexUtf8(input.sql) === actual.sqlSha256;

function receiptTarget(
  response: ModelSqlCompilationResponse | TransformSqlDraftDataSampleResponse
) {
  return response.schemaVersion === 'canvas-transform-sql-draft-data-sample.v1'
    ? response.sample
    : response;
}

async function request<T>(action: () => Promise<T>): Promise<T> {
  try {
    return await action();
  } catch (error) {
    if (error instanceof CanvasModelSqlQueryError) throw error;
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw modelSqlQueryFailure(error);
  }
}

class ApiCanvasModelSqlQuery implements ICanvasModelSqlQueryPort {
  constructor(
    private readonly api: ApiClient,
    private readonly sink: FrontendOperabilitySink
  ) {}

  private rejected(rail: Parameters<typeof createContractFailureEvent>[0]): never {
    recordFrontendOperabilityEvent(
      this.sink,
      createContractFailureEvent(rail, 'response-contract-rejected')
    );
    throw new CanvasModelSqlQueryError('contract');
  }

  context = (input: ModelSqlTarget, signal?: AbortSignal) => {
    return request(async () => {
      ModelSqlTargetSchema.parse(input);
      const parsed = ModelSqlContextResponseSchema.safeParse(
        await this.api.getJson(endpoint(input, 'sql-context'), { signal })
      );
      if (!parsed.success || !targetMatches(input, parsed.data))
        return this.rejected('ProjectCanvasModelSqlContext');
      return parsed.data;
    });
  };

  private post<T extends ModelSqlCompilationResponse | TransformSqlDraftDataSampleResponse>(
    input: ModelSqlCompilationRequest,
    spec: {
      schema: z.ZodType<T>;
      request: z.ZodType;
      leaf: string;
      rail: Parameters<typeof createContractFailureEvent>[0];
    },
    signal?: AbortSignal
  ): Promise<T> {
    return request(async () => {
      const parsed = spec.schema.safeParse(
        await this.api.postJson(endpoint(input, spec.leaf), spec.request.parse(input), { signal })
      );
      if (!parsed.success) return this.rejected(spec.rail);
      const target = receiptTarget(parsed.data);
      if (!targetMatches(input, target)) return this.rejected(spec.rail);
      if (!bufferMatches(input, parsed.data)) return this.rejected(spec.rail);
      if (target.draftRevision !== input.draftRevision) return this.rejected(spec.rail);
      return parsed.data;
    });
  }

  compile = async (input: ModelSqlCompilationRequest, signal?: AbortSignal) => {
    return this.post(
      input,
      {
        request: ModelSqlCompilationRequestSchema,
        leaf: 'sql-compilation',
        schema: ModelSqlCompilationResponseSchema,
        rail: 'CompileCanvasModelSql',
      },
      signal
    );
  };

  preview = async (input: TransformSqlDraftDataSampleRequest, signal?: AbortSignal) => {
    return this.post(
      input,
      {
        request: TransformSqlDraftDataSampleRequestSchema,
        leaf: 'data-sample',
        schema: TransformSqlDraftDataSampleResponseSchema,
        rail: 'PreviewCanvasTransformRows',
      },
      signal
    );
  };
}

export function createApiCanvasModelSqlQueryPort(
  api: ApiClient,
  sink: FrontendOperabilitySink
): ICanvasModelSqlQueryPort {
  return new ApiCanvasModelSqlQuery(api, sink);
}
