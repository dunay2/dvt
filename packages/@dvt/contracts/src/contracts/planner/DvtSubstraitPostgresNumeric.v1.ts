/**
 * @baseline ADR-0064, #4155
 * @decision Bind the result scale as a type argument so it is fixed before evaluation.
 * @consequence Only the final rounded numeric crosses the pinned Substrait boundary.
 * @version 1.0.0
 */
import { DVT_SUBSTRAIT_SPEC_COMMIT_SHA } from './DvtSubstraitProfile.v1.js';

const upstream = 'https://github.com/substrait-io/substrait/blob/' + DVT_SUBSTRAIT_SPEC_COMMIT_SHA;
const gap = 'https://github.com/dunay2/dvt/issues/4155#issuecomment-7907545827';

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
} as const;

const entry = DVT_SUBSTRAIT_POSTGRES_NUMERIC_V1.window_functions[0];
export const DVT_SUBSTRAIT_ROUNDED_AVERAGE_V1 = {
  kind: 'dvt-extension',
  entryId: 'dvt/postgres-numeric/v1/window-function/' + entry.name,
  category: 'window-function',
  profileStatus: 'supported-profile',
  identity: {
    sourceKind: 'dvt-simple-extension',
    urn: DVT_SUBSTRAIT_POSTGRES_NUMERIC_V1.urn,
    name: entry.name,
  },
  invocation: {
    signature: `${entry.name}:i64_dec`,
    argumentTypes: ['i64', 'dec'],
    minimumArgumentCount: 2,
    maximumArgumentCount: 2,
    outputType: 'dec',
    options: [],
  },
  evidenceRefs: [gap],
  admission: {
    kind: 'dvt-extension-proposal',
    extensionId: 'postgres-rounded-average',
    productUseCaseRef: 'dvt:#4155',
    coreSearchRef: upstream + '/proto/substrait/algebra.proto',
    standardExtensionSearchRef: upstream + '/extensions/functions_arithmetic_decimal.yaml',
    upstreamGapRef: gap,
    boundedVersion: '1.0.0',
    failClosedEvidenceRef: 'packages/@dvt/postgres-projection/test/modelSqlSource.average.test.ts',
    convergenceRef: gap,
    reviewedStandardEntryIds: [],
    targetConformance: {
      targetId: 'postgres',
      status: 'provider-accepted',
      evidenceRefs: ['apps/api/test/integration/sqlReadProof/modelSqlSource.test.ts'],
    },
    visualExposure: {
      status: 'not-exposed',
      rationale: 'Only SQL round trips preserve the explicit result scale and window.',
    },
  },
} as const;
