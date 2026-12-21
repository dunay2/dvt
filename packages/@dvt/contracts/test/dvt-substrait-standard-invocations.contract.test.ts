/** Explicit syntax, overloads and arity for selectable standard functions. */
import { describe, expect, it } from 'vitest';

import {
  DVT_SUBSTRAIT_CAPABILITY_CATALOG_V1,
  buildDvtSubstraitStandardCapabilityId,
  DvtSubstraitStandardCapabilityV1Schema,
} from '../src/substrait.js';

import { findCapability, standardEntry } from './dvt-substrait-capability-catalog.fixtures.js';
describe('DVT standard capability invocations', () => {
  it('admits only the bounded binary CONCAT invocation for field stacking', () => {
    const concatId = buildDvtSubstraitStandardCapabilityId('scalar-function', {
      sourceKind: 'simple-extension',
      urn: 'extension:io.substrait:functions_string',
      name: 'concat',
    });

    expect(findCapability(concatId)).toMatchObject({
      profileStatus: 'supported-profile',
      invocation: {
        signature: 'concat:str',
        argumentTypes: ['str'],
        minimumArgumentCount: 2,
        maximumArgumentCount: 2,
        outputType: 'str',
        options: [{ name: 'null_handling', preference: ['ACCEPT_NULLS'] }],
      },
      admission: {
        productUseCaseRef: 'dvt:#2921',
        targetConformance: [{ targetId: 'postgres', status: 'mapped' }],
        visualExposure: { status: 'exposed' },
      },
    });
    expect(
      DVT_SUBSTRAIT_CAPABILITY_CATALOG_V1.entries.filter(
        (entry) => entry.kind === 'standard' && entry.invocation !== undefined
      )
    ).toHaveLength(10);
  });

  it('admits only the bounded i64 DIVIDE invocation and exact PostgreSQL error posture', () => {
    const divideId = buildDvtSubstraitStandardCapabilityId('scalar-function', {
      sourceKind: 'simple-extension',
      urn: 'extension:io.substrait:functions_arithmetic',
      name: 'divide',
    });

    expect(findCapability(divideId)).toMatchObject({
      profileStatus: 'supported-profile',
      invocation: {
        signature: 'divide:i64_i64',
        argumentTypes: ['i64', 'i64'],
        minimumArgumentCount: 2,
        maximumArgumentCount: 2,
        outputType: 'i64',
        options: [
          { name: 'overflow', preference: ['ERROR'] },
          { name: 'on_domain_error', preference: ['ERROR'] },
          { name: 'on_division_by_zero', preference: ['ERROR'] },
        ],
      },
      admission: {
        productUseCaseRef: 'dvt:#3434',
        canonicalFixtureRef: 'docs/evidence/ED-20260928-transform-bigint-divide.md',
        semanticValidationRef: 'docs/evidence/ED-20260928-transform-bigint-divide.md',
        negativeValidationRef: 'docs/evidence/ED-20260928-transform-bigint-divide.md',
        targetConformance: [{ targetId: 'postgres', status: 'mapped' }],
        visualExposure: { status: 'exposed' },
      },
    });
  });

  it('admits the official unbounded variadic COALESCE invocation for PostgreSQL text', () => {
    const coalesceId = buildDvtSubstraitStandardCapabilityId('scalar-function', {
      sourceKind: 'simple-extension',
      urn: 'extension:io.substrait:functions_comparison',
      name: 'coalesce',
    });

    expect(findCapability(coalesceId)).toMatchObject({
      profileStatus: 'supported-profile',
      invocation: {
        signature: 'coalesce:any1',
        argumentTypes: ['any1'],
        minimumArgumentCount: 2,
        outputType: 'any1',
        options: [],
      },
      admission: {
        productUseCaseRef: 'dvt:#2935',
        targetConformance: [{ targetId: 'postgres', status: 'mapped' }],
        visualExposure: { status: 'exposed' },
      },
    });
    expect(findCapability(coalesceId)?.invocation).not.toHaveProperty('maximumArgumentCount');
  });

  it('admits the exact UTC year extraction invocation for timestamptz columns', () => {
    const extractId = buildDvtSubstraitStandardCapabilityId('scalar-function', {
      sourceKind: 'simple-extension',
      urn: 'extension:io.substrait:functions_datetime',
      name: 'extract',
    });

    expect(findCapability(extractId)).toMatchObject({
      profileStatus: 'supported-profile',
      invocation: {
        signature: 'extract:req_ptstz_str',
        argumentTypes: ['req', 'ptstz', 'str'],
        minimumArgumentCount: 3,
        maximumArgumentCount: 3,
        outputType: 'i64',
        options: [],
      },
      admission: {
        productUseCaseRef: 'dvt:#3101',
        targetConformance: [{ targetId: 'postgres', status: 'mapped' }],
        visualExposure: { status: 'exposed' },
      },
    });
  });

  it('rejects malformed or missing bounded CONCAT invocations', () => {
    const concat = findCapability(
      buildDvtSubstraitStandardCapabilityId('scalar-function', {
        sourceKind: 'simple-extension',
        urn: 'extension:io.substrait:functions_string',
        name: 'concat',
      })
    );
    if (concat?.kind !== 'standard') throw new Error('Expected the standard CONCAT capability.');

    const { invocation: _invocation, ...withoutInvocation } = concat;
    expect(DvtSubstraitStandardCapabilityV1Schema.safeParse(withoutInvocation).success).toBe(false);
    expect(
      DvtSubstraitStandardCapabilityV1Schema.safeParse({
        ...concat,
        invocation: { ...concat.invocation, signature: 'concat:str_str' },
      }).success
    ).toBe(false);
    expect(
      DvtSubstraitStandardCapabilityV1Schema.safeParse({
        ...concat,
        invocation: { ...concat.invocation, minimumArgumentCount: 1 },
      }).success
    ).toBe(false);
    expect(
      DvtSubstraitStandardCapabilityV1Schema.safeParse({
        ...concat,
        invocation: { ...concat.invocation, maximumArgumentCount: undefined },
      }).success
    ).toBe(false);
    expect(
      DvtSubstraitStandardCapabilityV1Schema.safeParse({
        ...concat,
        invocation: { ...concat.invocation, outputType: 'bool' },
      }).success
    ).toBe(false);
    expect(
      DvtSubstraitStandardCapabilityV1Schema.safeParse({
        ...concat,
        invocation: { ...concat.invocation, options: [] },
      }).success
    ).toBe(false);
  });

  it('rejects the retired exact arity field and malformed variadic COALESCE bounds', () => {
    const coalesce = findCapability(
      buildDvtSubstraitStandardCapabilityId('scalar-function', {
        sourceKind: 'simple-extension',
        urn: 'extension:io.substrait:functions_comparison',
        name: 'coalesce',
      })
    );
    if (coalesce?.kind !== 'standard') {
      throw new Error('Expected the standard COALESCE capability.');
    }

    expect(
      DvtSubstraitStandardCapabilityV1Schema.safeParse({
        ...coalesce,
        invocation: {
          signature: 'coalesce:any1',
          argumentTypes: ['any1'],
          argumentCount: 2,
          outputType: 'any1',
          options: [],
        },
      }).success
    ).toBe(false);
    const invertedRange = standardEntry('scalar-function', {
      sourceKind: 'simple-extension',
      urn: 'extension:io.substrait:functions_string',
      name: 'upper',
    });
    expect(
      DvtSubstraitStandardCapabilityV1Schema.safeParse({
        ...invertedRange,
        invocation: {
          signature: 'upper:str',
          argumentTypes: ['str'],
          minimumArgumentCount: 2,
          maximumArgumentCount: 1,
          outputType: 'str',
          options: [],
        },
      }).success
    ).toBe(false);
    expect(
      DvtSubstraitStandardCapabilityV1Schema.safeParse({
        ...coalesce,
        invocation: { ...coalesce.invocation, minimumArgumentCount: 1 },
      }).success
    ).toBe(false);
    expect(
      DvtSubstraitStandardCapabilityV1Schema.safeParse({
        ...coalesce,
        invocation: { ...coalesce.invocation, maximumArgumentCount: 2 },
      }).success
    ).toBe(false);
    expect(
      DvtSubstraitStandardCapabilityV1Schema.safeParse({
        ...coalesce,
        invocation: { ...coalesce.invocation, outputType: 'str' },
      }).success
    ).toBe(false);
  });
});
