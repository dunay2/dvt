import { z } from 'zod';

import { DbtModelSqlSelectionSchema } from '../contracts/dbt-project/DbtModelPreviewSql.v1.js';
import { RunParameterOverridesSchema } from '../contracts/dbt-project/RunParameters.v1.js';
import { DVT_POSTGRES_MAX_PUBLICATIONS } from '../contracts/engine/DvtPostgresRunBindings.v1.js';
import { ExecutionSelectionSchema } from '../contracts/planner/ExecutionSelection.v1.js';
import { ConcurrencyPolicySchema } from '../contracts/planner/PlannerPolicyVocabulary.v2.js';
import {
  DvtProtectedWorkspaceGraphProvenanceSchema,
  NonDvtPlanPreviewProvenanceSchema,
} from '../contracts/planner/PlanPreviewProvenance.v1.js';
import type { DvtPreviewConcurrency } from '../contracts/planner/TransformationFlowPreview.v1.js';

import { NonBlankStringSchema, RunContextSchema } from './common.js';
import { PreviewProfileSchema } from './plan-preview-profile.js';
import { GenericGraphSourceV1Schema } from './planner-graph.js';

const CommonPreviewRequestShape = {
  previewProfile: PreviewProfileSchema,
  context: RunContextSchema,
  selection: ExecutionSelectionSchema,
  planName: NonBlankStringSchema.optional(),
  persist: z.literal(true),
} as const;

const ProtectedDvtPreviewRequestSchema = z
  .object({
    ...CommonPreviewRequestShape,
    provenance: DvtProtectedWorkspaceGraphProvenanceSchema,
    concurrency: ConcurrencyPolicySchema.refine(
      (policy): policy is DvtPreviewConcurrency => policy.kind !== 'unbounded',
      'Protected publications require a finite concurrency limit.'
    ),
    graphSource: z.never().optional(),
  })
  .strict()
  .refine(
    ({ selection, concurrency }) => {
      const count = selection.nodeIds.length;
      if (count > DVT_POSTGRES_MAX_PUBLICATIONS) return false;
      return concurrency.kind === 'sequential' || concurrency.maxParallel <= count;
    },
    { path: ['concurrency'], message: 'The limit must fit the selected publication set.' }
  );

const ExternalGraphPreviewRequestSchema = z
  .object({
    ...CommonPreviewRequestShape,
    graphSource: GenericGraphSourceV1Schema,
    provenance: NonDvtPlanPreviewProvenanceSchema.optional(),
    parameterOverrides: RunParameterOverridesSchema.optional(),
    inspectDbtModel: DbtModelSqlSelectionSchema.optional(),
  })
  .strict()
  .refine(
    (request) =>
      request.parameterOverrides === undefined || request.provenance?.kind === 'dbt-project-files',
    {
      path: ['parameterOverrides'],
      message: 'Run parameter overrides require dbt file authority.',
    }
  )
  .refine(
    ({ inspectDbtModel, provenance, selection }) => {
      if (!inspectDbtModel) return true;
      if (provenance?.kind !== 'dbt-project-files' || provenance.operation) return false;
      return (
        selection.mode === 'explicit' &&
        selection.nodeIds.some((id) => id === inspectDbtModel.uniqueId) &&
        provenance.selectedUniqueIds.includes(inspectDbtModel.uniqueId)
      );
    },
    {
      path: ['inspectDbtModel'],
      message: 'SQL inspection requires an explicitly selected dbt file model.',
    }
  );

export const PlanPreviewRequestSchema = z.union([
  ProtectedDvtPreviewRequestSchema,
  ExternalGraphPreviewRequestSchema,
]);

export type PlanPreviewRequestSchemaT = z.infer<typeof PlanPreviewRequestSchema>;
