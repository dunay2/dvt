import { z } from 'zod';

import { DbtModelSqlSelectionSchema } from '../contracts/dbt-project/DbtModelPreviewSql.v1.js';
import { RunParameterOverridesSchema } from '../contracts/dbt-project/RunParameters.v1.js';
import { ExecutionSelectionSchema } from '../contracts/planner/ExecutionSelection.v1.js';
import {
  DvtProtectedWorkspaceGraphProvenanceSchema,
  NonDvtPlanPreviewProvenanceSchema,
} from '../contracts/planner/PlanPreviewProvenance.v1.js';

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
    graphSource: z.never().optional(),
  })
  .strict();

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
