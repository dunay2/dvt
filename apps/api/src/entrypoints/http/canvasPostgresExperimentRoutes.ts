/** POST admits only an explicit, bounded Preview campaign. GET never measures. */
import {
  CanvasPostgresExperimentSubjectSchema,
  MeasureCanvasPostgresVariantsSchema,
} from '@dvt/contracts';
import type { FastifyInstance } from 'fastify';

import { ExperimentUnavailable } from '../../application/ports/canvasPostgresExperiment.js';
import type { CanvasPostgresExperimentService } from '../../application/services/canvasPostgresExperiment.js';

import {
  registerPostgresEvidenceRoute,
  type PostgresEvidenceAuth,
  type EvidenceRequest,
} from './postgresEvidenceRoute.js';
import { RUNTIME_ROUTE_PATH } from './runtimeRoutes.constants.js';

type Dependencies = PostgresEvidenceAuth &
  Readonly<{
    experiments: Pick<CanvasPostgresExperimentService, 'measure' | 'list'> | undefined;
  }>;

const coordinates = { canvasId: true, transformNodeId: true } as const;
const path = CanvasPostgresExperimentSubjectSchema.pick(coordinates);
const subject = CanvasPostgresExperimentSubjectSchema.omit(coordinates);
const write = MeasureCanvasPostgresVariantsSchema.extend({ subject });

function parse(request: EvidenceRequest) {
  const ids = path.safeParse(request.params);
  if (!ids.success) return null;
  const { tenantId, projectId, environmentId, ...params } = request.query;
  if (request.method === 'GET') {
    const query = subject.safeParse(params);
    return query.success ? { ...ids.data, ...query.data } : null;
  }
  const body = write.safeParse(request.body);
  if (!body.success || Object.keys(params).length > 0) return null;
  return { ...body.data, subject: { ...ids.data, ...body.data.subject } };
}

export function registerCanvasPostgresExperimentRoutes(
  app: FastifyInstance,
  deps: Dependencies
): void {
  registerPostgresEvidenceRoute(app, deps, {
    url: RUNTIME_ROUTE_PATH.canvasPostgresExperiments,
    parse,
    unavailable: 'storage_unavailable',
    async execute(input, context) {
      if (!deps.experiments) throw new ExperimentUnavailable('storage_unavailable');
      if ('requestId' in input) return deps.experiments.measure(input, context);
      return deps.experiments.list(input, context);
    },
  });
}
