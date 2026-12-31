/**
 * Validate each provider extension against its declared capability and upstream gap.
 * @baseline ADR-0064: Substrait defines the bounded semantic profile.
 * @decision Bind a provider extension to its signature, upstream gap, execution target and visual exposure.
 * @version 1.0.0
 */
import { z } from 'zod';

import {
  DvtSubstraitExtensionProposalV1Schema,
  DvtSubstraitTargetConformanceV1Schema,
  DvtSubstraitVisualExposureV1Schema,
} from './DvtSubstraitCapabilityAdmission.v1.js';
import { DvtSubstraitFunctionInvocationV1Schema } from './DvtSubstraitFunctionInvocation.v1.js';
import {
  DVT_SUBSTRAIT_ROUNDED_AVERAGE_V1,
  DVT_SUBSTRAIT_ROUNDED_SHARE_V1,
} from './DvtSubstraitPostgresNumeric.v1.js';

const shapes = [DVT_SUBSTRAIT_ROUNDED_AVERAGE_V1, DVT_SUBSTRAIT_ROUNDED_SHARE_V1].map((entry) =>
  z.strictObject({
    kind: z.literal(entry.kind),
    entryId: z.literal(entry.entryId),
    category: z.literal(entry.category),
    profileStatus: z.literal(entry.profileStatus),
    identity: z.strictObject({
      sourceKind: z.literal(entry.identity.sourceKind),
      urn: z.literal(entry.identity.urn),
      name: z.literal(entry.identity.name),
    }),
    invocation: DvtSubstraitFunctionInvocationV1Schema.refine(
      (call) =>
        call.signature === entry.invocation.signature &&
        call.argumentTypes.length === entry.invocation.argumentTypes.length &&
        call.minimumArgumentCount === entry.invocation.minimumArgumentCount &&
        call.maximumArgumentCount === entry.invocation.maximumArgumentCount &&
        call.outputType === entry.invocation.outputType &&
        call.options.length === 0
    ),
    admission: DvtSubstraitExtensionProposalV1Schema.extend({
      extensionId: z.literal(entry.admission.extensionId),
      boundedVersion: z.literal(entry.admission.boundedVersion),
      reviewedStandardEntryIds: z.tuple([]),
      productUseCaseRef: z.literal(entry.admission.productUseCaseRef),
      upstreamGapRef: z.literal(entry.admission.upstreamGapRef),
      targetConformance: DvtSubstraitTargetConformanceV1Schema.extend({
        targetId: z.literal(entry.admission.targetConformance.targetId),
        status: z.literal(entry.admission.targetConformance.status),
      }),
      visualExposure: DvtSubstraitVisualExposureV1Schema.refine((v) => v.status === 'not-exposed'),
    }),
    evidenceRefs: z
      .array(
        z
          .string()
          .min(1)
          .refine((value) => value.trim() === value)
      )
      .min(1),
  })
);
export const DvtSubstraitBoundedExtensionV1Schema = z.discriminatedUnion('category', [
  shapes[0]!,
  shapes[1]!,
]);
