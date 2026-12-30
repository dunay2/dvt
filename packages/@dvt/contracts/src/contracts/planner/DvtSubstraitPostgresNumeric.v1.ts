/**
 * @baseline ADR-0064, #4155 and #4156
 * @decision Bind the result scale as a type argument so it is fixed before evaluation.
 * @consequence Only the final rounded numeric crosses the pinned Substrait boundary.
 * @version 1.0.0
 */
import { DVT_SUBSTRAIT_SPEC_COMMIT_SHA } from './DvtSubstraitProfile.v1.js';

const upstream = 'https://github.com/substrait-io/substrait/blob/' + DVT_SUBSTRAIT_SPEC_COMMIT_SHA;
const averageGap = 'https://github.com/dunay2/dvt/issues/4155#issuecomment-7907545827';

/** This declaration is serializable as a Substrait simple extension. */
export const DVT_SUBSTRAIT_POSTGRES_NUMERIC_V1 = {
  urn: 'extension:io.github.dunay2.dvt:postgres_numeric_v1',
  window_functions: [
    {
      name: 'round_avg',
      description:
        'PostgreSQL round(avg(x) over frame, S). Preserve bigint input through AVG. The type argument fixes S from 0 to 19.',
      impls: [
        {
          args: [
            { name: 'x', value: 'i64' },
            { name: 'result', type: 'DECIMAL<38,S>' },
          ],
          nullability: 'DECLARED_OUTPUT',
          window_type: 'PARTITION',
          decomposable: 'NONE',
          return: 'DECIMAL?<38,S>',
        },
      ],
    },
  ],
  scalar_functions: [
    {
      name: 'round_scaled_ratio',
      description:
        'PostgreSQL round(factor * numerator / divisor, S) without intermediate typmods. The caller supplies NULLIF(total, 0) and a result type fixing S from 0 to 38.',
      impls: [
        {
          args: [
            { name: 'factor', value: 'DECIMAL<P,F>' },
            { name: 'numerator', value: 'DECIMAL?<38,0>' },
            { name: 'divisor', value: 'DECIMAL?<38,0>' },
            { name: 'result', type: 'DECIMAL<38,S>' },
          ],
          nullability: 'DECLARED_OUTPUT',
          return: 'DECIMAL?<38,S>',
        },
      ],
    },
  ],
} as const;

const extension = {
  kind: 'dvt-extension',
  profileStatus: 'supported-profile',
} as const;
const provider = {
  sourceKind: 'dvt-simple-extension',
  urn: DVT_SUBSTRAIT_POSTGRES_NUMERIC_V1.urn,
} as const;
const proof = {
  kind: 'dvt-extension-proposal',
  boundedVersion: '1.0.0',
  reviewedStandardEntryIds: [],
  coreSearchRef: upstream + '/proto/substrait/algebra.proto',
  standardExtensionSearchRef: upstream + '/extensions/functions_arithmetic_decimal.yaml',
  targetConformance: {
    targetId: 'postgres',
    status: 'provider-accepted',
    evidenceRefs: ['apps/api/test/integration/sqlReadProof/modelSqlSource.test.ts'],
  },
} as const;
const average = DVT_SUBSTRAIT_POSTGRES_NUMERIC_V1.window_functions[0];

export const DVT_SUBSTRAIT_ROUNDED_AVERAGE_V1 = {
  ...extension,
  entryId: `dvt/postgres-numeric/v1/window-function/${average.name}`,
  category: 'window-function',
  identity: { ...provider, name: average.name },
  invocation: {
    signature: `${average.name}:i64_dec`,
    argumentTypes: ['i64', 'dec'],
    minimumArgumentCount: 2,
    maximumArgumentCount: 2,
    outputType: 'dec',
    options: [],
  },
  evidenceRefs: [averageGap],
  admission: {
    ...proof,
    extensionId: 'postgres-rounded-average',
    productUseCaseRef: 'dvt:#4155',
    upstreamGapRef: averageGap,
    convergenceRef: averageGap,
    failClosedEvidenceRef: 'packages/@dvt/postgres-projection/test/modelSqlSource.average.test.ts',
    visualExposure: {
      status: 'not-exposed',
      rationale: 'Only SQL round trips preserve the explicit result scale and window.',
    },
  },
} as const;

const shareGap = 'https://github.com/dunay2/dvt/issues/4156#issuecomment-7908081710';
const share = DVT_SUBSTRAIT_POSTGRES_NUMERIC_V1.scalar_functions[0];
export const DVT_SUBSTRAIT_ROUNDED_SHARE_V1 = {
  ...extension,
  entryId: `dvt/postgres-numeric/v1/scalar-function/${share.name}`,
  category: 'scalar-function',
  identity: { ...provider, name: share.name },
  invocation: {
    signature: `${share.name}:dec_dec_dec_dec`,
    argumentTypes: ['dec', 'dec', 'dec', 'dec'],
    minimumArgumentCount: 4,
    maximumArgumentCount: 4,
    outputType: 'dec',
    options: [],
  },
  evidenceRefs: [shareGap],
  admission: {
    ...proof,
    extensionId: 'postgres-rounded-share',
    productUseCaseRef: 'dvt:#4156',
    upstreamGapRef: shareGap,
    convergenceRef: shareGap,
    failClosedEvidenceRef: 'packages/@dvt/postgres-projection/test/modelSqlSource.share.test.ts',
    visualExposure: {
      status: 'not-exposed',
      rationale: 'Model SQL must provide an explicit factor, NULLIF guard and scale.',
    },
  },
} as const;
