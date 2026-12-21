/** Bound PostgreSQL numeric calls cannot shadow official Substrait functions. */
import { describe, expect, it } from 'vitest';

import {
  DVT_SUBSTRAIT_CAPABILITY_CATALOG_V1,
  DVT_SUBSTRAIT_ROUNDED_AVERAGE_V1,
  DvtSubstraitExtensionProposalV1Schema,
  assertDvtSubstraitExtensionProposalV1,
  buildDvtSubstraitStandardCapabilityId,
  DvtSubstraitCapabilityCatalogV1Schema,
  type DvtSubstraitCapabilityCatalogV1,
} from '../src/substrait.js';

const LOWER_ID = buildDvtSubstraitStandardCapabilityId('scalar-function', {
  sourceKind: 'simple-extension',
  urn: 'extension:io.substrait:functions_string',
  name: 'lower',
});
function extensionProposal(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return { ...DVT_SUBSTRAIT_ROUNDED_AVERAGE_V1.admission, ...overrides };
}
describe('Bounded extensions require standard-first validation', () => {
  it('rejects a private extension that duplicates a reviewed standard identity', () => {
    expect(() =>
      assertDvtSubstraitExtensionProposalV1(
        DVT_SUBSTRAIT_CAPABILITY_CATALOG_V1,
        extensionProposal({ reviewedStandardEntryIds: [LOWER_ID] })
      )
    ).toThrow(/duplicates admitted or candidate standard capability/i);
  });

  it('requires explicit upstream gap evidence before a bounded DVT extension review', () => {
    expect(
      DvtSubstraitExtensionProposalV1Schema.safeParse(
        extensionProposal({ upstreamGapRef: undefined })
      ).success
    ).toBe(false);

    expect(
      assertDvtSubstraitExtensionProposalV1(
        DVT_SUBSTRAIT_CAPABILITY_CATALOG_V1,
        extensionProposal()
      )
    ).toMatchObject({ extensionId: 'postgres-rounded-average' });
  });
});
const catalog = DVT_SUBSTRAIT_CAPABILITY_CATALOG_V1;
function average(): Extract<
  DvtSubstraitCapabilityCatalogV1['entries'][number],
  { kind: 'dvt-extension' }
> {
  const entry = catalog.entries.find(
    (e) => e.kind === 'dvt-extension' && e.identity.name === 'round_avg'
  );
  if (entry?.kind !== 'dvt-extension') throw new Error('Missing PostgreSQL rounded average.');
  return entry;
}

describe('PostgreSQL numeric extensions', () => {
  it('admits only the pinned NULLIF and the separate scaled ratio with an explicit scale', () => {
    const nullif = catalog.entries.find(
      (e) =>
        e.kind === 'standard' &&
        e.identity.sourceKind === 'simple-extension' &&
        e.identity.name === 'nullif'
    );
    expect(nullif).toMatchObject({
      category: 'scalar-function',
      profileStatus: 'supported-profile',
      identity: { urn: 'extension:io.substrait:functions_comparison' },
      invocation: {
        signature: 'nullif:any1_any1',
        argumentTypes: ['any1', 'any1'],
        outputType: 'any1',
        minimumArgumentCount: 2,
        maximumArgumentCount: 2,
        options: [],
      },
      admission: { visualExposure: { status: 'not-exposed' } },
    });
    const ratio = catalog.entries.find(
      (e) => e.kind === 'dvt-extension' && e.identity.name === 'round_scaled_ratio'
    );
    expect(ratio).toMatchObject({
      category: 'scalar-function',
      profileStatus: 'supported-profile',
      identity: { urn: 'extension:io.github.dunay2.dvt:postgres_numeric_v1' },
      invocation: {
        signature: 'round_scaled_ratio:dec_dec_dec_dec',
        argumentTypes: ['dec', 'dec', 'dec', 'dec'],
        minimumArgumentCount: 4,
        maximumArgumentCount: 4,
        outputType: 'dec',
        options: [],
      },
      admission: {
        boundedVersion: '1.0.0',
        productUseCaseRef: 'dvt:#4156',
        targetConformance: { targetId: 'postgres', status: 'provider-accepted' },
        visualExposure: { status: 'not-exposed' },
      },
    });
    const window = average();
    for (const mismatched of [
      { admission: window.admission },
      { invocation: window.invocation },
      { category: window.category },
      { identity: window.identity },
    ]) {
      expect(
        DvtSubstraitCapabilityCatalogV1Schema.safeParse({
          ...catalog,
          entries: [{ ...ratio, ...mismatched }],
        }).success
      ).toBe(false);
    }
  });
  it('binds only the bounded average to its exact profile and target', () => {
    expect(average()).toMatchObject({
      category: 'window-function',
      profileStatus: 'supported-profile',
      identity: { urn: 'extension:io.github.dunay2.dvt:postgres_numeric_v1', name: 'round_avg' },
      invocation: {
        signature: 'round_avg:i64_dec',
        argumentTypes: ['i64', 'dec'],
        outputType: 'dec',
        options: [],
      },
      admission: {
        boundedVersion: '1.0.0',
        productUseCaseRef: 'dvt:#4155',
        targetConformance: { targetId: 'postgres', status: 'provider-accepted' },
        visualExposure: { status: 'not-exposed' },
      },
    });
  });
  it('requires the version, target, type argument, exact signature and upstream gap', () => {
    const entry = average();
    const { admission, identity, invocation } = entry;
    for (const invalid of [
      { admission: undefined },
      { admission: { ...admission, upstreamGapRef: undefined } },
      { admission: { ...admission, boundedVersion: '2.0.0' } },
      {
        admission: {
          ...admission,
          targetConformance: { ...admission.targetConformance, targetId: 'any' },
        },
      },
      {
        admission: {
          ...admission,
          reviewedStandardEntryIds: [catalog.entries.find((e) => e.kind === 'standard')!.entryId],
        },
      },
      { entryId: 'other' },
      { identity: { ...identity, urn: 'extension:io.substrait:functions_arithmetic' } },
      { identity: { ...identity, name: 'avg' } },
      {
        invocation: {
          ...invocation,
          signature: 'round_avg:i64_i32',
          argumentTypes: ['i64', 'i32'],
        },
      },
      { invocation: { ...invocation, options: [{ name: 'rounding', preference: ['truncate'] }] } },
      { category: 'scalar-function' },
    ]) {
      expect(
        DvtSubstraitCapabilityCatalogV1Schema.safeParse({
          ...catalog,
          entries: [{ ...entry, ...invalid }],
        }).success,
        JSON.stringify(invalid)
      ).toBe(false);
    }
  });
});
