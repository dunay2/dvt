import { existsSync } from 'node:fs';
import { URL } from 'node:url';

import { sha256HexUtf8 } from '@dvt/crypto';
import { describe, expect, it } from 'vitest';

import { DVT_SUBSTRAIT_STANDARD_CANDIDATES_V1 } from '../src/contracts/planner/DvtSubstraitStandardCandidates.v1.js';
import {
  DVT_SUBSTRAIT_CAPABILITY_CATALOG_V1,
  DvtSubstraitStandardCapabilityV1Schema,
  buildDvtSubstraitStandardCapabilityId,
  canonicalizeDvtSubstraitCapabilityCatalogV1,
  type DvtSubstraitCapabilityCatalogV1,
  type DvtSubstraitStandardCapabilityV1,
} from '../src/substrait.js';

const LOWER_ID = buildDvtSubstraitStandardCapabilityId('scalar-function', {
  sourceKind: 'simple-extension',
  urn: 'extension:io.substrait:functions_string',
  name: 'lower',
});
const STRUCT_ID = buildDvtSubstraitStandardCapabilityId('type', {
  sourceKind: 'core',
  message: 'substrait.Type',
  selector: 'kind.struct',
});
const NESTED_EXPRESSION_ID = buildDvtSubstraitStandardCapabilityId('expression-form', {
  sourceKind: 'core',
  message: 'substrait.Expression',
  selector: 'rex_type.nested',
});
const CONDITIONAL_ID = buildDvtSubstraitStandardCapabilityId('expression-form', {
  sourceKind: 'core',
  message: 'substrait.Expression',
  selector: 'rex_type.if_then',
});
const COUNT_ID = buildDvtSubstraitStandardCapabilityId('aggregate-function', {
  sourceKind: 'simple-extension',
  urn: 'extension:io.substrait:functions_aggregate_generic',
  name: 'count',
});
const rankingWindowIds = new Set(
  ['rank', 'dense_rank'].map((name) =>
    buildDvtSubstraitStandardCapabilityId('window-function', {
      sourceKind: 'simple-extension',
      urn: 'extension:io.substrait:functions_arithmetic',
      name,
    })
  )
);
const lagWindowId = buildDvtSubstraitStandardCapabilityId('window-function', {
  sourceKind: 'simple-extension',
  urn: 'extension:io.substrait:functions_arithmetic',
  name: 'lag',
});
const newMonthlyScalarIds = new Set([
  buildDvtSubstraitStandardCapabilityId('scalar-function', {
    sourceKind: 'simple-extension',
    urn: 'extension:io.substrait:functions_arithmetic_decimal',
    name: 'multiply',
  }),
  buildDvtSubstraitStandardCapabilityId('scalar-function', {
    sourceKind: 'simple-extension',
    urn: 'extension:io.substrait:functions_string',
    name: 'left',
  }),
  buildDvtSubstraitStandardCapabilityId('scalar-function', {
    sourceKind: 'simple-extension',
    urn: 'extension:io.substrait:functions_arithmetic_decimal',
    name: 'subtract',
  }),
]);
const decimalSumId = buildDvtSubstraitStandardCapabilityId('aggregate-function', {
  sourceKind: 'simple-extension',
  urn: 'extension:io.substrait:functions_arithmetic_decimal',
  name: 'sum',
});

function lowerCapability(): DvtSubstraitStandardCapabilityV1 {
  const entry = DVT_SUBSTRAIT_CAPABILITY_CATALOG_V1.entries.find(
    (candidate) => candidate.entryId === LOWER_ID
  );
  if (entry?.kind !== 'standard') throw new Error('Expected the standard lower capability.');
  return entry;
}

type Capability = DvtSubstraitCapabilityCatalogV1['entries'][number];

function beforeIntegerArithmetic(entry: Capability): Capability {
  if (entry.kind !== 'standard' || !entry.overloads) return entry;
  const added = new Set(['sum:i32', 'add:i32_i32', 'subtract:i32_i32', 'multiply:i32_i32']);
  return { ...entry, overloads: entry.overloads.filter(({ signature }) => !added.has(signature)) };
}

function historicalCatalogFingerprint(catalog: DvtSubstraitCapabilityCatalogV1): string {
  const entries = catalog.entries.map(beforeIntegerArithmetic);
  const canonical = canonicalizeDvtSubstraitCapabilityCatalogV1({ ...catalog, entries });
  const prior = {
    ...canonical,
    profile: {
      ...canonical.profile,
      specVersion: '0.101.0',
      specCommitSha: '2653e55516c8c07529cde9bc81c64e4ae3537515',
    },
  };
  return sha256HexUtf8(JSON.stringify(prior));
}

describe('DVT Substrait standard-first capability admission', () => {
  const fieldTypes = [
    'i16',
    'i32',
    'fp32',
    'date',
    'fixed_char',
    'varchar',
    'binary',
    'uuid',
    'precision_timestamp',
  ];
  const newCoreTypes = new Set(['i16', 'fp32', 'fixed_char', 'varchar', 'binary']);
  const beforeFieldTypes = {
    ...DVT_SUBSTRAIT_CAPABILITY_CATALOG_V1,
    entries: DVT_SUBSTRAIT_CAPABILITY_CATALOG_V1.entries.flatMap((entry) => {
      const historicalOmissions = [
        entry.entryId === 'dvt/postgres-numeric/v1/scalar-function/round_scaled_ratio',
        entry.entryId ===
          buildDvtSubstraitStandardCapabilityId('scalar-function', {
            sourceKind: 'simple-extension',
            urn: 'extension:io.substrait:functions_comparison',
            name: 'nullif',
          }),
        entry.entryId === 'dvt/postgres-numeric/v1/window-function/round_avg',
        entry.entryId ===
          buildDvtSubstraitStandardCapabilityId('relation', {
            sourceKind: 'core',
            message: 'substrait.ReferenceRel',
          }),
        rankingWindowIds.has(entry.entryId),
        entry.entryId === lagWindowId,
        newMonthlyScalarIds.has(entry.entryId),
      ];
      if (historicalOmissions.some(Boolean)) return [];
      if ([decimalSumId, CONDITIONAL_ID].includes(entry.entryId))
        return DVT_SUBSTRAIT_STANDARD_CANDIDATES_V1.filter(
          (candidate) => candidate.entryId === entry.entryId
        );
      if (entry.kind === 'standard' && entry.entryId === COUNT_ID) {
        const { overloads: _overloads, ...historicalCount } = entry;
        return [historicalCount];
      }
      if (entry.kind !== 'standard' || entry.admission?.productUseCaseRef !== 'dvt:#4039')
        return [entry];
      if (newCoreTypes.has(entry.entryId.split('.').at(-1)!)) return [];
      return DVT_SUBSTRAIT_STANDARD_CANDIDATES_V1.filter(
        (candidate) => candidate.entryId === entry.entryId
      );
    }),
  };
  it('admits both COUNT arities and the canonical conditional expression', () => {
    expect(
      DVT_SUBSTRAIT_CAPABILITY_CATALOG_V1.entries.find((entry) => entry.entryId === COUNT_ID)
    ).toMatchObject({
      overloads: [
        {
          signature: 'count:',
          argumentTypes: [],
          minimumArgumentCount: 0,
          maximumArgumentCount: 0,
        },
        {
          signature: 'count:any',
          argumentTypes: ['any'],
          minimumArgumentCount: 1,
          maximumArgumentCount: 1,
        },
      ],
    });
    expect(
      DVT_SUBSTRAIT_CAPABILITY_CATALOG_V1.entries.find((entry) => entry.entryId === CONDITIONAL_ID)
    ).toMatchObject({
      profileStatus: 'supported-profile',
      admission: { productUseCaseRef: 'dvt:#4156' },
    });
  });
  it('admits both pinned ranking windows with a PostgreSQL target binding', () => {
    const entries = DVT_SUBSTRAIT_CAPABILITY_CATALOG_V1.entries.filter((entry) =>
      rankingWindowIds.has(entry.entryId)
    );
    expect(entries).toHaveLength(2);
    for (const entry of entries) {
      expect(entry).toMatchObject({
        profileStatus: 'supported-profile',
        admission: {
          productUseCaseRef: 'dvt:#4155',
          targetConformance: [expect.objectContaining({ targetId: 'postgres', status: 'mapped' })],
        },
      });
    }
  });

  it('admits the pinned LAG function for Model SQL with a PostgreSQL target binding', () => {
    expect(
      DVT_SUBSTRAIT_CAPABILITY_CATALOG_V1.entries.find((entry) => entry.entryId === lagWindowId)
    ).toMatchObject({
      profileStatus: 'supported-profile',
      admission: {
        productUseCaseRef: 'dvt:#4155',
        targetConformance: [expect.objectContaining({ targetId: 'postgres', status: 'mapped' })],
      },
    });
  });

  it('admits the verified PostgreSQL field types through the pinned core profile', () => {
    for (const name of fieldTypes) {
      const entryId = buildDvtSubstraitStandardCapabilityId('type', {
        sourceKind: 'core',
        message: 'substrait.Type',
        selector: `kind.${name}`,
      });
      expect(
        DVT_SUBSTRAIT_CAPABILITY_CATALOG_V1.entries.find((entry) => entry.entryId === entryId)
      ).toMatchObject({
        profileStatus: 'supported-profile',
        admission: { productUseCaseRef: 'dvt:#4039' },
      });
    }
    expect(historicalCatalogFingerprint(beforeFieldTypes)).toBe(
      'cd68da2f6dcf9cf43ebae0d704b2fd2e479f33964fa45a67c5123616d7cc8682'
    );
  });

  it('preserves previously published capabilities when admitting decimal and cast', () => {
    const decimalId = buildDvtSubstraitStandardCapabilityId('type', {
      sourceKind: 'core',
      message: 'substrait.Type',
      selector: 'kind.decimal',
    });
    const castId = buildDvtSubstraitStandardCapabilityId('expression-form', {
      sourceKind: 'core',
      message: 'substrait.Expression',
      selector: 'rex_type.cast',
    });
    const admissions = new Map([
      [decimalId, 'dvt:#4032'],
      [castId, 'dvt:#4049'],
    ]);
    const previousEntries = new Map(
      DVT_SUBSTRAIT_STANDARD_CANDIDATES_V1.filter((entry) => admissions.has(entry.entryId)).map(
        (entry) => [entry.entryId, entry]
      )
    );
    expect(previousEntries.size).toBe(admissions.size);
    for (const [entryId, productUseCaseRef] of admissions) {
      expect(
        DVT_SUBSTRAIT_CAPABILITY_CATALOG_V1.entries.find((entry) => entry.entryId === entryId)
      ).toMatchObject({ profileStatus: 'supported-profile', admission: { productUseCaseRef } });
    }
    const previous = {
      ...beforeFieldTypes,
      entries: beforeFieldTypes.entries.map((entry) => previousEntries.get(entry.entryId) ?? entry),
    };
    // Reconstruct the catalog before these two admissions without replacing its fingerprint.
    expect(historicalCatalogFingerprint(previous)).toBe(
      'f36095bf7065f4bf342e57895b9c0d58de8d76161b0c46943abcc3993a0fed88'
    );
  });

  it.each([
    { targetConformance: undefined },
    { targetConformance: [] },
    { targetConformance: [{ targetId: 'postgres', status: 'mapped', evidenceRefs: [] }] },
    { targetConformance: [{ targetId: 'postgres', evidenceRefs: ['dvt:#3485'] }] },
    {
      targetConformance: Array.from({ length: 2 }, () => ({
        targetId: 'postgres',
        status: 'mapped',
        evidenceRefs: ['dvt:#3485'],
      })),
    },
    { visualExposure: undefined },
    { visualExposure: { status: 'exposed', evidenceRefs: [] } },
    { visualExposure: { status: 'not-exposed', rationale: '' } },
  ])('rejects incomplete or ambiguous admission posture: %j', (posture) => {
    const lower = lowerCapability();
    expect(
      DvtSubstraitStandardCapabilityV1Schema.safeParse({
        ...lower,
        admission: { ...lower.admission, ...posture },
      }).success
    ).toBe(false);
  });

  it('keeps every admitted local proof resolvable after implementation hard cuts', () => {
    const proofs = DVT_SUBSTRAIT_CAPABILITY_CATALOG_V1.entries.flatMap((entry) =>
      entry.kind === 'standard' && entry.admission != null
        ? [
            entry.admission.canonicalFixtureRef,
            entry.admission.semanticValidationRef,
            entry.admission.negativeValidationRef,
          ]
        : []
    );
    const repository = new URL('../../../../', import.meta.url);
    expect(proofs.length).toBeGreaterThan(0);
    for (const proof of new Set(proofs)) {
      expect(existsSync(new URL(proof, repository)), proof).toBe(true);
    }
  });

  it('admits structured construction as one unavailable target slice', () => {
    const structuredCapabilities = [STRUCT_ID, NESTED_EXPRESSION_ID].map((entryId) =>
      DVT_SUBSTRAIT_CAPABILITY_CATALOG_V1.entries.find((candidate) => candidate.entryId === entryId)
    );

    expect(structuredCapabilities).toEqual([
      expect.objectContaining({
        profileStatus: 'supported-profile',
        admission: expect.objectContaining({
          targetConformance: [
            expect.objectContaining({ targetId: 'postgres', status: 'unavailable' }),
          ],
          visualExposure: { status: 'not-exposed', rationale: expect.any(String) },
        }),
      }),
      expect.objectContaining({
        profileStatus: 'supported-profile',
        admission: expect.objectContaining({
          targetConformance: [
            expect.objectContaining({ targetId: 'postgres', status: 'unavailable' }),
          ],
        }),
      }),
    ]);
  });

  it('retains complete conformance evidence without implying provider acceptance', () => {
    const lower = lowerCapability();

    expect(lower).toMatchObject({
      profileStatus: 'supported-profile',
      admission: {
        kind: 'standard-admission',
        targetConformance: expect.arrayContaining([
          expect.objectContaining({ targetId: 'postgres', status: 'mapped' }),
        ]),
        visualExposure: { status: 'exposed', evidenceRefs: expect.any(Array) },
      },
    });
    expect(lower.admission?.targetConformance).not.toEqual(
      expect.arrayContaining([expect.objectContaining({ status: 'provider-accepted' })])
    );
  });

  it('rejects supported status when the admission evidence is incomplete', () => {
    const lower = lowerCapability();

    expect(
      DvtSubstraitStandardCapabilityV1Schema.safeParse({ ...lower, admission: undefined }).success
    ).toBe(false);
    expect(
      DvtSubstraitStandardCapabilityV1Schema.safeParse({
        ...lower,
        admission: { ...lower.admission, negativeValidationRef: undefined },
      }).success
    ).toBe(false);
  });
});
