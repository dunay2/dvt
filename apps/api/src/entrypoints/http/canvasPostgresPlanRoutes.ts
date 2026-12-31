/** Protect immutable target plan observations independently of the read-only SQL route. */
import { CanvasPostgresPlanSubjectSchema, RecordCanvasPostgresPlanSchema } from '@dvt/contracts';
import type { FastifyInstance } from 'fastify';

import type { CanvasPostgresPlanEvidenceService } from '../../application/services/canvasPostgresPlanEvidence.js';

import {
  registerPostgresEvidenceRoute,
  type EvidenceRequest,
  type PostgresEvidenceAuth,
} from './postgresEvidenceRoute.js';
import { RUNTIME_ROUTE_PATH } from './runtimeRoutes.constants.js';

type Dependencies = PostgresEvidenceAuth &
  Readonly<{ plans: Pick<CanvasPostgresPlanEvidenceService, 'record' | 'list'> }>;
const coordinates = { canvasId: true, transformNodeId: true } as const;
const path = CanvasPostgresPlanSubjectSchema.pick(coordinates);
const write = RecordCanvasPostgresPlanSchema.omit(coordinates);
const read = CanvasPostgresPlanSubjectSchema.omit(coordinates);

function parsePlanRequest(request: EvidenceRequest) {
  const ids = path.safeParse(request.params);
  if (!ids.success) return null;
  const { tenantId, projectId, environmentId, ...params } = request.query;
  if (request.method === 'POST') {
    const body = write.safeParse(request.body);
    if (!body.success || Object.keys(params).length > 0) return null;
    return { ...ids.data, ...body.data };
  }
  const query = read.safeParse(params);
  return query.success ? { ...ids.data, ...query.data } : null;
}

export function registerCanvasPostgresPlanRoutes(app: FastifyInstance, deps: Dependencies): void {
  registerPostgresEvidenceRoute(app, deps, {
    url: RUNTIME_ROUTE_PATH.canvasPostgresPlans,
    parse: parsePlanRequest,
    unavailable: 'history_unavailable',
    async execute(input, context) {
      return 'requestId' in input
        ? deps.plans.record(RecordCanvasPostgresPlanSchema.parse(input), context)
        : deps.plans.list(input, context);
    },
  });
}
