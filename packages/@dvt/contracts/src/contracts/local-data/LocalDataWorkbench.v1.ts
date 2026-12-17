/**
 * Owned concern: Public capture and bounded LOCAL preview DTOs. No connection secrets or physical locators.
 * @baseline ADR-0058: Capture through governed warehouse source references.
 * @decision Bound preview requests and keep connection secrets and storage locators private.
 * @version 1.0.0
 */
import { z } from 'zod';

import { ConnectedSourceRefSchema } from '../source-import/ConnectedSourceRef.v1.js';

import { LocalDataAcquisitionPolicyV1Schema } from './LocalDataAcquisition.v1.js';
import { LocalDataGenerationManifestV1Schema } from './LocalDataGeneration.v1.js';
import {
  LocalDataCaptureIdV1Schema,
  LocalDataGenerationIdV1Schema,
  LocalDatasetIdV1Schema,
} from './LocalDataIdentity.v1.js';
import { LocalDataSha256Schema } from './localDataPrimitives.js';

export const MAX_LOCAL_DATA_PREVIEW_ROWS = 50;
export const MAX_LOCAL_DATA_PREVIEW_OFFSET = 100000;
export const MAX_LOCAL_DATA_DATASETS = 64;

export const LocalDataCaptureCommandV1Schema = z
  .object({
    localDatasetId: LocalDatasetIdV1Schema,
    captureId: LocalDataCaptureIdV1Schema,
    sourceRef: ConnectedSourceRefSchema,
    policy: LocalDataAcquisitionPolicyV1Schema,
    expectedHeadGenerationId: LocalDataGenerationIdV1Schema.nullable(),
    expectedPublicationToken: LocalDataSha256Schema.optional(),
  })
  .strict();

export const LocalDataCaptureReceiptV1Schema = z
  .object({
    disposition: z.enum(['published', 'already_published']),
    generation: LocalDataGenerationManifestV1Schema,
  })
  .strict();

export const LocalDataDatasetHeadsV1Schema = z
  .array(LocalDataGenerationManifestV1Schema)
  .max(MAX_LOCAL_DATA_DATASETS);

export const LocalDataCaptureSelectionV1Schema = z
  .object({
    localDatasetId: LocalDatasetIdV1Schema,
    captureId: LocalDataCaptureIdV1Schema,
  })
  .strict();

export const LocalDataGenerationSelectionV1Schema = z
  .object({
    mode: z.literal('local'),
    localDatasetId: LocalDatasetIdV1Schema,
    generationId: LocalDataGenerationIdV1Schema,
  })
  .strict();

export const LocalDataPreviewPageRequestV1Schema = z
  .object({
    localDatasetId: LocalDatasetIdV1Schema,
    generationId: LocalDataGenerationIdV1Schema,
    limit: z.number().int().min(1).max(MAX_LOCAL_DATA_PREVIEW_ROWS),
    offset: z.number().int().min(0).max(MAX_LOCAL_DATA_PREVIEW_OFFSET),
  })
  .strict();

export const LocalDataPreviewPageV1Schema = z
  .object({
    generation: LocalDataGenerationManifestV1Schema,
    rows: z.array(z.array(z.string().nullable()).max(32)).max(MAX_LOCAL_DATA_PREVIEW_ROWS),
  })
  .strict()
  .refine(
    ({ rows, generation }) =>
      rows.every((row) => row.length === generation.request.schema.columns.length),
    { path: ['rows'], message: 'LOCAL preview rows must match the captured column count.' }
  );

export type LocalDataCaptureCommandV1 = z.input<typeof LocalDataCaptureCommandV1Schema>;
export type LocalDataCaptureReceiptV1 = z.output<typeof LocalDataCaptureReceiptV1Schema>;
export type LocalDataPreviewPageRequestV1 = z.input<typeof LocalDataPreviewPageRequestV1Schema>;
export type LocalDataPreviewPageV1 = z.output<typeof LocalDataPreviewPageV1Schema>;
