/**
 * Standard capability identities and the shared shape of their admission evidence.
 * @baseline ADR-0064: Substrait defines the bounded semantic profile.
 * @decision Identify standard messages and extension families with explicit admission evidence.
 * @version 1.0.0
 */
import type { DvtSubstraitStandardAdmissionEvidenceV1 } from './DvtSubstraitCapabilityAdmission.v1.js';
import {
  buildDvtSubstraitStandardCapabilityId,
  type DvtSubstraitCapabilityCategory,
} from './DvtSubstraitCapabilityIdentity.v1.js';
import type { DvtSubstraitFunctionInvocationV1 } from './DvtSubstraitFunctionInvocation.v1.js';

export const standardId = (
  category: DvtSubstraitCapabilityCategory,
  message: string,
  selector?: string
): string =>
  buildDvtSubstraitStandardCapabilityId(category, {
    sourceKind: 'core',
    message,
    ...(selector ? { selector } : {}),
  });
export const functionId = (
  category: 'scalar-function' | 'aggregate-function' | 'window-function',
  family: string,
  name: string
): string =>
  buildDvtSubstraitStandardCapabilityId(category, {
    sourceKind: 'simple-extension',
    urn: `extension:io.substrait:${family}`,
    name,
  });

export interface SupportedCapabilityGroup {
  readonly entryIds: readonly string[];
  readonly useCaseRefs: readonly string[];
  readonly proofRef: string;
  readonly targetConformance: readonly Pick<
    DvtSubstraitStandardAdmissionEvidenceV1['targetConformance'][number],
    'targetId' | 'status'
  >[];
  readonly visualExposure:
    | { readonly status: 'exposed' }
    | Extract<DvtSubstraitStandardAdmissionEvidenceV1['visualExposure'], { status: 'not-exposed' }>;
  readonly invocationByEntryId?: Readonly<Record<string, DvtSubstraitFunctionInvocationV1>>;
  readonly overloadsByEntryId?: Readonly<
    Record<string, readonly DvtSubstraitFunctionInvocationV1[]>
  >;
}
