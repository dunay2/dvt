/**
 * Standard admissions that constrain function calls in addition to the selected identity.
 * @baseline ADR-0064: Substrait defines the bounded semantic profile.
 * @decision Associate standard functions with their admitted invocations, proof and provider support.
 * @version 1.0.0
 */
import {
  functionId,
  standardId,
  type SupportedCapabilityGroup,
} from './DvtSubstraitStandardSelection.v1.js';
const CONCAT_ID = functionId('scalar-function', 'functions_string', 'concat');
const CONCAT_WS_ID = functionId('scalar-function', 'functions_string', 'concat_ws');
const COALESCE_ID = functionId('scalar-function', 'functions_comparison', 'coalesce');
const EXTRACT_ID = functionId('scalar-function', 'functions_datetime', 'extract');
const DIVIDE_ID = functionId('scalar-function', 'functions_arithmetic', 'divide');
const SUM_ID = functionId('aggregate-function', 'functions_arithmetic', 'sum');
const COUNT_ID = functionId('aggregate-function', 'functions_aggregate_generic', 'count');
const DECIMAL_SUM_ID = functionId('aggregate-function', 'functions_arithmetic_decimal', 'sum');
const DECIMAL_MULTIPLY_ID = functionId(
  'scalar-function',
  'functions_arithmetic_decimal',
  'multiply'
);
const DECIMAL_SUBTRACT_ID = functionId(
  'scalar-function',
  'functions_arithmetic_decimal',
  'subtract'
);
const LEFT_ID = functionId('scalar-function', 'functions_string', 'left');
const NULLIF_ID = functionId('scalar-function', 'functions_comparison', 'nullif');
export const invocationGroups: readonly SupportedCapabilityGroup[] = [
  {
    entryIds: [NULLIF_ID],
    useCaseRefs: ['dvt:#4156'],
    proofRef: 'apps/api/test/integration/sqlReadProof/modelSqlSource.test.ts',
    targetConformance: [{ targetId: 'postgres', status: 'mapped' }],
    visualExposure: {
      status: 'not-exposed',
      rationale: 'Bound by the explicit Model SQL NULLIF comparison.',
    },
    invocationByEntryId: {
      [NULLIF_ID]: {
        signature: 'nullif:any1_any1',
        argumentTypes: ['any1', 'any1'],
        minimumArgumentCount: 2,
        maximumArgumentCount: 2,
        outputType: 'any1',
        options: [],
      },
    },
  },
  {
    entryIds: [DECIMAL_SUM_ID, DECIMAL_SUBTRACT_ID, DECIMAL_MULTIPLY_ID, LEFT_ID],
    useCaseRefs: ['dvt:#4156'],
    proofRef: 'docs/evidence/ED-20261214-raven-etl-qa.md',
    targetConformance: [{ targetId: 'postgres', status: 'mapped' }],
    visualExposure: { status: 'not-exposed', rationale: 'Authored as Model SQL targets.' },
    invocationByEntryId: {
      [DECIMAL_SUM_ID]: {
        signature: 'sum:dec',
        argumentTypes: ['dec'],
        minimumArgumentCount: 1,
        maximumArgumentCount: 1,
        outputType: 'dec',
        options: [{ name: 'overflow', preference: ['ERROR'] }],
      },
      [DECIMAL_MULTIPLY_ID]: {
        signature: 'multiply:dec_dec',
        argumentTypes: ['dec', 'dec'],
        minimumArgumentCount: 2,
        maximumArgumentCount: 2,
        outputType: 'dec',
        options: [{ name: 'overflow', preference: ['ERROR'] }],
      },
      [DECIMAL_SUBTRACT_ID]: {
        signature: 'subtract:dec_dec',
        argumentTypes: ['dec', 'dec'],
        minimumArgumentCount: 2,
        maximumArgumentCount: 2,
        outputType: 'dec',
        options: [{ name: 'overflow', preference: ['ERROR'] }],
      },
      [LEFT_ID]: {
        signature: 'left:str_i32',
        argumentTypes: ['str', 'i32'],
        minimumArgumentCount: 2,
        maximumArgumentCount: 2,
        outputType: 'str',
        options: [],
      },
    },
  },
  {
    entryIds: [SUM_ID],
    useCaseRefs: ['dvt:#3456'],
    proofRef: 'apps/api/test/integration/dvtSumSql.integration.test.ts',
    targetConformance: [{ targetId: 'postgres', status: 'mapped' }],
    visualExposure: { status: 'exposed' },
    overloadsByEntryId: {
      [SUM_ID]: ['i32', 'i64', 'fp64'].map((type) => ({
        signature: `sum:${type}`,
        argumentTypes: [type],
        minimumArgumentCount: 1,
        maximumArgumentCount: 1,
        outputType: type === 'i32' ? 'i64' : type,
        options: [{ name: 'overflow', preference: ['ERROR'] }],
      })),
    },
  },
  {
    entryIds: [CONCAT_WS_ID],
    useCaseRefs: ['dvt:#3456'],
    proofRef: 'apps/api/test/integration/dvtScalarSql.integration.test.ts',
    targetConformance: [{ targetId: 'postgres', status: 'mapped' }],
    visualExposure: { status: 'exposed' },
    invocationByEntryId: {
      [CONCAT_WS_ID]: {
        signature: 'concat_ws:str_str',
        argumentTypes: ['str', 'str'],
        minimumArgumentCount: 2,
        outputType: 'str',
        options: [],
      },
    },
  },
  {
    entryIds: [DIVIDE_ID],
    useCaseRefs: ['dvt:#3434'],
    proofRef: 'docs/evidence/ED-20260928-transform-bigint-divide.md',
    targetConformance: [{ targetId: 'postgres', status: 'mapped' }],
    visualExposure: { status: 'exposed' },
    invocationByEntryId: {
      [DIVIDE_ID]: {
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
    },
  },
  ...['add', 'subtract', 'multiply'].map((name): SupportedCapabilityGroup => ({
    entryIds: [functionId('scalar-function', 'functions_arithmetic', name)],
    useCaseRefs: ['dvt:#3419'],
    proofRef: 'packages/@dvt/postgres-projection/test/relationalArithmetic.test.ts',
    targetConformance: [{ targetId: 'postgres', status: 'mapped' }],
    visualExposure: { status: 'exposed' },
    overloadsByEntryId: {
      [functionId('scalar-function', 'functions_arithmetic', name)]: ['i32', 'i64', 'fp64'].map(
        (type) => ({
          signature: `${name}:${type}_${type}`,
          argumentTypes: [type, type],
          minimumArgumentCount: 2,
          maximumArgumentCount: 2,
          outputType: type,
          options:
            type !== 'fp64'
              ? [{ name: 'overflow', preference: ['ERROR'] }]
              : [{ name: 'rounding', preference: ['TIE_TO_EVEN'] }],
        })
      ),
    },
  })),
  {
    entryIds: [CONCAT_ID],
    useCaseRefs: ['dvt:#2642', 'dvt:#2921'],
    proofRef: 'docs/evidence/ED-20260908-algebraic-derived-output.md',
    targetConformance: [{ targetId: 'postgres', status: 'mapped' }],
    visualExposure: { status: 'exposed' },
    invocationByEntryId: {
      [CONCAT_ID]: {
        signature: 'concat:str',
        argumentTypes: ['str'],
        minimumArgumentCount: 2,
        maximumArgumentCount: 2,
        outputType: 'str',
        options: [{ name: 'null_handling', preference: ['ACCEPT_NULLS'] }],
      },
    },
  },
  {
    entryIds: [COALESCE_ID],
    useCaseRefs: ['dvt:#2935'],
    proofRef: 'docs/evidence/ED-20260911-substrait-coalesce-variadic-admission.md',
    targetConformance: [{ targetId: 'postgres', status: 'mapped' }],
    visualExposure: { status: 'exposed' },
    invocationByEntryId: {
      [COALESCE_ID]: {
        signature: 'coalesce:any1',
        argumentTypes: ['any1'],
        minimumArgumentCount: 2,
        outputType: 'any1',
        options: [],
      },
    },
  },
  {
    entryIds: [
      EXTRACT_ID,
      standardId('type', 'substrait.Type', 'kind.precision_timestamp_tz'),
      standardId('type', 'substrait.Type', 'kind.i64'),
    ],
    useCaseRefs: ['dvt:#2935', 'dvt:#3101'],
    proofRef: 'docs/evidence/ED-20260910-timestamp-column-function.md',
    targetConformance: [{ targetId: 'postgres', status: 'mapped' }],
    visualExposure: { status: 'exposed' },
    invocationByEntryId: {
      [EXTRACT_ID]: {
        signature: 'extract:req_ptstz_str',
        argumentTypes: ['req', 'ptstz', 'str'],
        minimumArgumentCount: 3,
        maximumArgumentCount: 3,
        outputType: 'i64',
        options: [],
      },
    },
  },
  {
    entryIds: [
      standardId('relation', 'substrait.AggregateRel'),
      COUNT_ID,
      standardId('type', 'substrait.Type', 'kind.i64'),
    ],
    useCaseRefs: ['dvt:#2641', 'dvt:#2642'],
    proofRef: 'docs/evidence/ED-20260831-vtx2-substrait-grouping.md',
    targetConformance: [{ targetId: 'postgres', status: 'mapped' }],
    visualExposure: { status: 'exposed' },
    overloadsByEntryId: {
      [COUNT_ID]: [
        {
          signature: 'count:',
          argumentTypes: [],
          minimumArgumentCount: 0,
          maximumArgumentCount: 0,
          outputType: 'i64',
          options: [],
        },
        {
          signature: 'count:any',
          argumentTypes: ['any'],
          minimumArgumentCount: 1,
          maximumArgumentCount: 1,
          outputType: 'i64',
          options: [],
        },
      ],
    },
  },
];
