/**
 * @baseline ADR-0064: Substrait semantic reference and bounded logical profile
 * @decision Validate and serialize the capability read model deterministically.
 * @consequence Supported status rejects without complete admission evidence.
 * @version 1.0.0
 */
import { z } from 'zod';

import {
  DvtSubstraitExtensionProposalV1Schema,
  DvtSubstraitTargetConformanceV1Schema,
  DvtSubstraitVisualExposureV1Schema,
  DvtSubstraitStandardAdmissionEvidenceV1Schema,
  type DvtSubstraitStandardAdmissionEvidenceV1,
} from './DvtSubstraitCapabilityAdmission.v1.js';
import {
  DvtSubstraitCapabilityCategorySchema,
  DvtSubstraitProductNeedStatusSchema,
  DvtSubstraitStandardProfileStatusSchema,
  DvtSubstraitStandardSemanticIdentityV1Schema,
  buildDvtSubstraitProductNeedCapabilityId,
  buildDvtSubstraitStandardCapabilityId,
} from './DvtSubstraitCapabilityIdentity.v1.js';
import { DvtSubstraitFunctionInvocationV1Schema } from './DvtSubstraitFunctionInvocation.v1.js';
import { DVT_SUBSTRAIT_ROUNDED_AVERAGE_V1 } from './DvtSubstraitPostgresNumeric.v1.js';
import { DvtSubstraitProfileRefV1Schema } from './DvtSubstraitProfile.v1.js';
const NonBlankStringSchema = z
  .string()
  .refine(
    (value) => value.length > 0 && value === value.trim(),
    'Expected a non-blank string without exterior whitespace.'
  );
const EvidenceRefsSchema = z.array(NonBlankStringSchema).min(1);
const compareStrings = (left: string, right: string): number =>
  left === right ? 0 : left < right ? -1 : 1;
export const DVT_SUBSTRAIT_CAPABILITY_CATALOG_SCHEMA_VERSION =
  'dvt-substrait-capability-catalog.v1' as const;

export * from './DvtSubstraitFunctionInvocation.v1.js';

export const DvtSubstraitStandardCapabilityV1Schema = z
  .object({
    kind: z.literal('standard'),
    entryId: NonBlankStringSchema,
    category: DvtSubstraitCapabilityCategorySchema,
    identity: DvtSubstraitStandardSemanticIdentityV1Schema,
    profileStatus: DvtSubstraitStandardProfileStatusSchema,
    evidenceRefs: EvidenceRefsSchema,
    admission: DvtSubstraitStandardAdmissionEvidenceV1Schema.optional(),
    invocation: DvtSubstraitFunctionInvocationV1Schema.optional(),
    overloads: z.array(DvtSubstraitFunctionInvocationV1Schema).min(2).optional(),
  })
  .strict()
  .superRefine((entry, context) => {
    const expectedId = buildDvtSubstraitStandardCapabilityId(entry.category, entry.identity);
    if (entry.entryId !== expectedId) {
      context.addIssue({
        code: 'custom',
        message: `Capability entryId must be derived from the exact Substrait identity: ${expectedId}.`,
        path: ['entryId'],
      });
    }
    const functionCategory = ['scalar-function', 'aggregate-function', 'window-function'].includes(
      entry.category
    );
    if (entry.identity.sourceKind === 'core' && functionCategory) {
      context.addIssue({
        code: 'custom',
        message: 'Substrait function families require their official simple-extension identity.',
        path: ['identity'],
      });
    }
    if (
      entry.identity.sourceKind === 'simple-extension' &&
      (entry.category === 'relation' || entry.category === 'expression-form')
    ) {
      context.addIssue({
        code: 'custom',
        message: 'Relations and expression forms require core Substrait identity.',
        path: ['identity'],
      });
    }
    if (entry.profileStatus === 'supported-profile' && entry.admission === undefined) {
      context.addIssue({
        code: 'custom',
        message: 'supported-profile requires complete standard-first admission evidence.',
        path: ['admission'],
      });
    }
    if (entry.profileStatus !== 'supported-profile' && entry.admission !== undefined) {
      context.addIssue({
        code: 'custom',
        message: 'Only supported-profile capabilities may carry admission evidence.',
        path: ['admission'],
      });
    }
    if (entry.invocation !== undefined && entry.overloads !== undefined) {
      context.addIssue({
        code: 'custom',
        message: 'Declare one invocation or its overloads, not both.',
        path: ['overloads'],
      });
    }
    if (
      entry.overloads != null &&
      new Set(entry.overloads.map((overload) => overload.signature)).size !== entry.overloads.length
    ) {
      context.addIssue({
        code: 'custom',
        message: 'Overload signatures must be unique.',
        path: ['overloads'],
      });
    }
    for (const invocation of entry.overloads ??
      (entry.invocation == null ? [] : [entry.invocation])) {
      const isFunction =
        entry.identity.sourceKind === 'simple-extension' &&
        ['scalar-function', 'aggregate-function', 'window-function'].includes(entry.category);
      if (!isFunction) {
        context.addIssue({
          code: 'custom',
          message: 'Only official simple-extension functions may expose an invocation.',
          path: ['invocation'],
        });
      }
      const expectedName = `${entry.identity.sourceKind === 'simple-extension' ? entry.identity.name : ''}:`;
      if (!invocation.signature.startsWith(expectedName)) {
        context.addIssue({
          code: 'custom',
          message: 'Invocation signature must retain the exact function identity name.',
          path: ['invocation', 'signature'],
        });
      }
    }
    const isSupportedConcat =
      entry.profileStatus === 'supported-profile' &&
      entry.category === 'scalar-function' &&
      entry.identity.sourceKind === 'simple-extension' &&
      entry.identity.urn === 'extension:io.substrait:functions_string' &&
      entry.identity.name === 'concat';
    if (isSupportedConcat) {
      const invocation = entry.invocation;
      if (
        invocation == null ||
        invocation.signature !== 'concat:str' ||
        invocation.argumentTypes.length !== 1 ||
        invocation.argumentTypes[0] !== 'str' ||
        invocation.minimumArgumentCount !== 2 ||
        invocation.maximumArgumentCount !== 2 ||
        invocation.outputType !== 'str' ||
        invocation.options.length !== 1 ||
        invocation.options[0]?.name !== 'null_handling' ||
        invocation.options[0].preference.length !== 1 ||
        invocation.options[0].preference[0] !== 'ACCEPT_NULLS'
      ) {
        context.addIssue({
          code: 'custom',
          message:
            'Supported CONCAT requires the official variadic signature and bounded DVT arity.',
          path: ['invocation'],
        });
      }
    }
    const isSupportedCoalesce =
      entry.profileStatus === 'supported-profile' &&
      entry.category === 'scalar-function' &&
      entry.identity.sourceKind === 'simple-extension' &&
      entry.identity.urn === 'extension:io.substrait:functions_comparison' &&
      entry.identity.name === 'coalesce';
    if (isSupportedCoalesce) {
      const invocation = entry.invocation;
      if (
        invocation == null ||
        invocation.signature !== 'coalesce:any1' ||
        invocation.argumentTypes.length !== 1 ||
        invocation.argumentTypes[0] !== 'any1' ||
        invocation.minimumArgumentCount !== 2 ||
        invocation.maximumArgumentCount !== undefined ||
        invocation.outputType !== 'any1' ||
        invocation.options.length !== 0
      ) {
        context.addIssue({
          code: 'custom',
          message:
            'Supported COALESCE requires the official unbounded variadic signature with minimum arity two.',
          path: ['invocation'],
        });
      }
    }
  });
export const DvtSubstraitProductNeedCapabilityV1Schema = z
  .object({
    kind: z.literal('product-need'),
    entryId: NonBlankStringSchema,
    category: DvtSubstraitCapabilityCategorySchema,
    productNeedId: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    productNeed: NonBlankStringSchema,
    profileStatus: DvtSubstraitProductNeedStatusSchema,
    extensionPoint: NonBlankStringSchema.optional(),
    evidenceRefs: EvidenceRefsSchema,
  })
  .strict()
  .superRefine((entry, context) => {
    const expectedId = buildDvtSubstraitProductNeedCapabilityId(
      entry.category,
      entry.productNeedId
    );
    if (entry.entryId !== expectedId) {
      context.addIssue({
        code: 'custom',
        message: `Expected derived entryId ${expectedId}.`,
        path: ['entryId'],
      });
    }
    if (entry.profileStatus === 'candidate-extension' && entry.extensionPoint === undefined) {
      context.addIssue({
        code: 'custom',
        message: 'candidate-extension requires an explicit Substrait extension point.',
        path: ['extensionPoint'],
      });
    }
  });
/** DVT-owned functions require a reviewed gap and a versioned, exact provider binding. */
const average = DVT_SUBSTRAIT_ROUNDED_AVERAGE_V1;
export const DvtSubstraitBoundedExtensionV1Schema = z.strictObject({
  kind: z.literal(average.kind),
  entryId: z.literal(average.entryId),
  category: z.literal(average.category),
  profileStatus: z.literal(average.profileStatus),
  identity: z.strictObject({
    sourceKind: z.literal(average.identity.sourceKind),
    urn: z.literal(average.identity.urn),
    name: z.literal(average.identity.name),
  }),
  invocation: DvtSubstraitFunctionInvocationV1Schema.refine(
    (call) =>
      call.signature === average.invocation.signature &&
      call.argumentTypes.length === 2 &&
      call.minimumArgumentCount === average.invocation.minimumArgumentCount &&
      call.maximumArgumentCount === average.invocation.maximumArgumentCount &&
      call.outputType === average.invocation.outputType &&
      call.options.length === 0
  ),
  admission: DvtSubstraitExtensionProposalV1Schema.extend({
    extensionId: z.literal(average.admission.extensionId),
    boundedVersion: z.literal(average.admission.boundedVersion),
    reviewedStandardEntryIds: z.tuple([]),
    productUseCaseRef: z.literal(average.admission.productUseCaseRef),
    upstreamGapRef: z.literal(average.admission.upstreamGapRef),
    targetConformance: DvtSubstraitTargetConformanceV1Schema.extend({
      targetId: z.literal(average.admission.targetConformance.targetId),
      status: z.literal(average.admission.targetConformance.status),
    }),
    visualExposure: DvtSubstraitVisualExposureV1Schema.refine((v) => v.status === 'not-exposed'),
  }),
  evidenceRefs: EvidenceRefsSchema,
});

export const DvtSubstraitCapabilityEntryV1Schema = z.discriminatedUnion('kind', [
  DvtSubstraitBoundedExtensionV1Schema,
  DvtSubstraitStandardCapabilityV1Schema,
  DvtSubstraitProductNeedCapabilityV1Schema,
]);
export const DvtSubstraitCapabilityCatalogV1Schema = z
  .object({
    schemaVersion: z.literal(DVT_SUBSTRAIT_CAPABILITY_CATALOG_SCHEMA_VERSION),
    profile: DvtSubstraitProfileRefV1Schema,
    entries: z.array(DvtSubstraitCapabilityEntryV1Schema),
  })
  .strict()
  .superRefine((catalog, context) => {
    const seen = new Set<string>();
    catalog.entries.forEach((entry, index) => {
      if (seen.has(entry.entryId)) {
        context.addIssue({
          code: 'custom',
          message: `Duplicate Substrait capability entry ${entry.entryId}.`,
          path: ['entries', index, 'entryId'],
        });
      }
      seen.add(entry.entryId);
    });
  });

export type DvtSubstraitStandardCapabilityV1 = z.infer<
  typeof DvtSubstraitStandardCapabilityV1Schema
>;

export type DvtSubstraitProductNeedCapabilityV1 = z.infer<
  typeof DvtSubstraitProductNeedCapabilityV1Schema
>;
export type DvtSubstraitCapabilityCatalogV1 = z.infer<typeof DvtSubstraitCapabilityCatalogV1Schema>;

function canonicalAdmission(
  admission: DvtSubstraitStandardAdmissionEvidenceV1
): DvtSubstraitStandardAdmissionEvidenceV1 {
  return {
    ...admission,
    targetConformance: admission.targetConformance
      .map((target) => ({ ...target, evidenceRefs: [...target.evidenceRefs].sort(compareStrings) }))
      .sort((left, right) => compareStrings(left.targetId, right.targetId)),
    stableIdentity:
      admission.stableIdentity.status === 'proved'
        ? {
            ...admission.stableIdentity,
            evidenceRefs: [...admission.stableIdentity.evidenceRefs].sort(compareStrings),
          }
        : admission.stableIdentity,
    visualExposure:
      admission.visualExposure.status === 'exposed'
        ? {
            ...admission.visualExposure,
            evidenceRefs: [...admission.visualExposure.evidenceRefs].sort(compareStrings),
          }
        : admission.visualExposure,
  };
}

export function canonicalizeDvtSubstraitCapabilityCatalogV1(
  input: unknown
): DvtSubstraitCapabilityCatalogV1 {
  const parsed = DvtSubstraitCapabilityCatalogV1Schema.parse(input);
  return {
    ...parsed,
    entries: parsed.entries
      .map((entry) => {
        const evidenceRefs = [...entry.evidenceRefs].sort(compareStrings);
        if (entry.kind === 'standard' && entry.admission)
          return { ...entry, evidenceRefs, admission: canonicalAdmission(entry.admission) };
        return { ...entry, evidenceRefs };
      })
      .sort((left, right) => compareStrings(left.entryId, right.entryId)),
  };
}

export function serializeDvtSubstraitCapabilityCatalogV1(input: unknown): string {
  return JSON.stringify(canonicalizeDvtSubstraitCapabilityCatalogV1(input));
}
