/**
 * @baseline ADR-0064: Substrait semantic reference and bounded logical profile
 * @decision Attach typed evidence from one admission-group collection.
 * @consequence No ID-set switch or parallel supported-capability registry remains.
 * @version 1.0.0
 */
import {
  DvtSubstraitStandardAdmissionEvidenceV1Schema,
  type DvtSubstraitStandardAdmissionEvidenceV1,
} from './DvtSubstraitCapabilityAdmission.v1.js';
import {
  DvtSubstraitStandardCapabilityV1Schema,
  type DvtSubstraitStandardCapabilityV1,
} from './DvtSubstraitCapabilityCatalogSchema.v1.js';
import { invocationGroups } from './DvtSubstraitStandardGroups.v1.js';
import {
  functionId,
  standardId,
  type SupportedCapabilityGroup,
} from './DvtSubstraitStandardSelection.v1.js';

const LOWER_ID = functionId('scalar-function', 'functions_string', 'lower');
const SUPPORTED_CAPABILITY_GROUPS: readonly SupportedCapabilityGroup[] = [
  ...invocationGroups,
  {
    entryIds: [standardId('relation', 'substrait.ReferenceRel')],
    useCaseRefs: ['dvt:#4156'],
    proofRef: 'apps/api/test/integration/sqlReadProof/modelSqlSharedSources.test.ts',
    targetConformance: [{ targetId: 'postgres', status: 'mapped' }],
    visualExposure: {
      status: 'not-exposed',
      rationale: 'Compiled from shared nonrecursive SQL subqueries.',
    },
  },
  {
    entryIds: [standardId('expression-form', 'substrait.Expression', 'rex_type.if_then')],
    useCaseRefs: ['dvt:#4156'],
    proofRef: 'docs/evidence/ED-20261211-model-sql-aggregate-measures.md',
    targetConformance: [{ targetId: 'postgres', status: 'mapped' }],
    visualExposure: { status: 'not-exposed', rationale: 'Authored as a Model SQL sum argument.' },
  },
  {
    entryIds: [
      'i16',
      'i32',
      'fp32',
      'date',
      'fixed_char',
      'varchar',
      'binary',
      'uuid',
      'precision_timestamp',
    ].map((kind) => standardId('type', 'substrait.Type', `kind.${kind}`)),
    useCaseRefs: ['dvt:#4039'],
    proofRef: 'apps/api/test/integration/sqlReadProof/modelSqlPublicationTypes.test.ts',
    targetConformance: [{ targetId: 'postgres', status: 'mapped' }],
    visualExposure: { status: 'exposed' },
  },
  {
    entryIds: [standardId('type', 'substrait.Type', 'kind.decimal')],
    useCaseRefs: ['dvt:#4032'],
    proofRef: 'packages/@dvt/postgres-projection/test/modelSqlSource.decimal.test.ts',
    targetConformance: [{ targetId: 'postgres', status: 'mapped' }],
    visualExposure: { status: 'exposed' },
  },
  {
    entryIds: [
      functionId('scalar-function', 'functions_comparison', 'is_null'),
      functionId('scalar-function', 'functions_comparison', 'is_not_null'),
    ],
    useCaseRefs: ['dvt:#3135'],
    proofRef: 'docs/evidence/ED-20260913-join-null-predicates.md',
    targetConformance: [{ targetId: 'postgres', status: 'mapped' }],
    visualExposure: { status: 'exposed' },
  },
  {
    entryIds: [
      standardId('relation', 'substrait.ReadRel', 'read_type.named_table'),
      standardId('relation', 'substrait.RelCommon', 'emit_kind.emit'),
      standardId('relation', 'substrait.ProjectRel'),
      standardId('expression-form', 'substrait.Expression', 'rex_type.selection'),
      standardId('expression-form', 'substrait.Expression', 'rex_type.scalar_function'),
      standardId('type', 'substrait.Type', 'kind.string'),
      functionId('scalar-function', 'functions_string', 'trim'),
      functionId('scalar-function', 'functions_string', 'upper'),
    ],
    useCaseRefs: ['dvt:#2598'],
    proofRef: 'docs/evidence/ED-20260826-vtx2-substrait-card-pilot.md',
    targetConformance: [{ targetId: 'postgres', status: 'mapped' }],
    visualExposure: { status: 'exposed' },
  },
  {
    entryIds: [standardId('expression-form', 'substrait.Expression', 'rex_type.cast')],
    useCaseRefs: ['dvt:#4049'],
    proofRef: 'packages/@dvt/postgres-projection/test/relationalScalarCast.test.ts',
    targetConformance: [{ targetId: 'postgres', status: 'mapped' }],
    visualExposure: { status: 'exposed' },
  },
  {
    entryIds: [LOWER_ID],
    useCaseRefs: ['dvt:#2598', 'dvt:#2827'],
    proofRef: 'docs/evidence/ED-20260902-transform-function-alias-authoring.md',
    targetConformance: [{ targetId: 'postgres', status: 'mapped' }],
    visualExposure: { status: 'exposed' },
  },
  {
    entryIds: [standardId('relation', 'substrait.FilterRel')],
    useCaseRefs: ['dvt:#2642', 'dvt:#2894'],
    proofRef: 'docs/evidence/ED-20260903-source-filter-capability-admission.md',
    targetConformance: [{ targetId: 'postgres', status: 'mapped' }],
    visualExposure: { status: 'exposed' },
  },
  {
    entryIds: [
      functionId('scalar-function', 'functions_boolean', 'and'),
      functionId('scalar-function', 'functions_boolean', 'or'),
      functionId('scalar-function', 'functions_comparison', 'not_equal'),
      functionId('scalar-function', 'functions_comparison', 'gt'),
      functionId('scalar-function', 'functions_comparison', 'gte'),
      functionId('scalar-function', 'functions_comparison', 'lt'),
      functionId('scalar-function', 'functions_comparison', 'lte'),
    ],
    useCaseRefs: ['dvt:#3087'],
    proofRef: 'apps/web/src/app/views/canvas/canvasSelectedJoinConditionPersistence.test.ts',
    targetConformance: [{ targetId: 'postgres', status: 'mapped' }],
    visualExposure: { status: 'exposed' },
  },
  {
    entryIds: [
      standardId('relation', 'substrait.JoinRel', 'JoinType.JOIN_TYPE_INNER'),
      functionId('scalar-function', 'functions_comparison', 'equal'),
      standardId('type', 'substrait.Type', 'kind.bool'),
    ],
    useCaseRefs: ['dvt:#2634'],
    proofRef: 'docs/evidence/ED-20260826-vtx2-substrait-card-pilot.md',
    targetConformance: [{ targetId: 'postgres', status: 'mapped' }],
    visualExposure: { status: 'exposed' },
  },
  {
    entryIds: [standardId('relation', 'substrait.JoinRel', 'JoinType.JOIN_TYPE_LEFT')],
    useCaseRefs: ['dvt:#3307'],
    proofRef: 'docs/evidence/ED-20260919-left-join-end-to-end.md',
    targetConformance: [{ targetId: 'postgres', status: 'mapped' }],
    visualExposure: { status: 'exposed' },
  },
  {
    entryIds: [
      standardId('relation', 'substrait.JoinRel', 'JoinType.JOIN_TYPE_RIGHT'),
      standardId('relation', 'substrait.JoinRel', 'JoinType.JOIN_TYPE_OUTER'),
    ],
    useCaseRefs: ['dvt:#3308'],
    proofRef: 'docs/evidence/ED-20260919-right-full-join-end-to-end.md',
    targetConformance: [{ targetId: 'postgres', status: 'mapped' }],
    visualExposure: { status: 'exposed' },
  },
  {
    entryIds: [
      standardId('relation', 'substrait.JoinRel', 'JoinType.JOIN_TYPE_LEFT_SEMI'),
      standardId('relation', 'substrait.JoinRel', 'JoinType.JOIN_TYPE_LEFT_ANTI'),
      standardId('relation', 'substrait.JoinRel', 'JoinType.JOIN_TYPE_RIGHT_SEMI'),
      standardId('relation', 'substrait.JoinRel', 'JoinType.JOIN_TYPE_RIGHT_ANTI'),
    ],
    useCaseRefs: ['dvt:#3320'],
    proofRef: 'docs/evidence/ED-20260919-semi-anti-join-end-to-end.md',
    targetConformance: [{ targetId: 'postgres', status: 'mapped' }],
    visualExposure: { status: 'exposed' },
  },
  {
    entryIds: [standardId('relation', 'substrait.CrossRel')],
    useCaseRefs: ['dvt:#3322'],
    proofRef: 'docs/evidence/ED-20260919-cross-join-end-to-end.md',
    targetConformance: [{ targetId: 'postgres', status: 'mapped' }],
    visualExposure: { status: 'exposed' },
  },
  {
    entryIds: [
      standardId('relation', 'substrait.SortRel'),
      standardId('relation', 'substrait.FetchRel'),
    ],
    useCaseRefs: ['dvt:#3324'],
    proofRef: 'docs/evidence/ED-20260920-sort-fetch-end-to-end.md',
    targetConformance: [{ targetId: 'postgres', status: 'mapped' }],
    visualExposure: { status: 'exposed' },
  },
  {
    entryIds: [standardId('type', 'substrait.Type', 'kind.fp64')],
    useCaseRefs: ['dvt:semantic-workbench-lab'],
    proofRef: 'apps/web/src/app/labs/semanticWorkbenchFixture.test.ts',
    targetConformance: [{ targetId: 'postgres', status: 'mapped' }],
    visualExposure: { status: 'exposed' },
  },
  {
    entryIds: [
      standardId('expression-form', 'substrait.Expression', 'rex_type.window_function'),
      functionId('window-function', 'functions_arithmetic', 'row_number'),
    ],
    useCaseRefs: ['dvt:#2641', 'dvt:#2642'],
    proofRef: 'docs/evidence/ED-20260831-vtx2-substrait-row-number-window.md',
    targetConformance: [{ targetId: 'postgres', status: 'mapped' }],
    visualExposure: { status: 'exposed' },
  },
  {
    entryIds: [
      functionId('window-function', 'functions_arithmetic', 'rank'),
      functionId('window-function', 'functions_arithmetic', 'dense_rank'),
    ],
    useCaseRefs: ['dvt:#4155'],
    proofRef: 'docs/evidence/ED-20261210-model-sql-ranking-windows.md',
    targetConformance: [{ targetId: 'postgres', status: 'mapped' }],
    visualExposure: { status: 'not-exposed', rationale: 'Authored as Model SQL targets.' },
  },
  {
    entryIds: [functionId('window-function', 'functions_arithmetic', 'lag')],
    useCaseRefs: ['dvt:#4155'],
    proofRef: 'docs/evidence/ED-20261210-model-sql-lag.md',
    targetConformance: [{ targetId: 'postgres', status: 'mapped' }],
    visualExposure: { status: 'not-exposed', rationale: 'Authored as Model SQL targets.' },
  },
  {
    entryIds: [
      standardId('expression-form', 'substrait.Expression', 'rex_type.literal'),
      standardId('type', 'substrait.Type', 'kind.precision_timestamp_tz'),
    ],
    useCaseRefs: ['dvt:#2833'],
    proofRef: 'docs/evidence/ED-20260902-canvas-calculated-column-authoring.md',
    targetConformance: [{ targetId: 'postgres', status: 'mapped' }],
    visualExposure: { status: 'exposed' },
  },
  {
    entryIds: [standardId('relation', 'substrait.SetRel', 'SetOp.SET_OP_UNION_ALL')],
    useCaseRefs: ['dvt:#2634'],
    proofRef: 'docs/evidence/ED-20260831-vtx2-substrait-union-all.md',
    targetConformance: [{ targetId: 'postgres', status: 'mapped' }],
    visualExposure: { status: 'exposed' },
  },
  {
    entryIds: [standardId('relation', 'substrait.SetRel', 'SetOp.SET_OP_UNION_DISTINCT')],
    useCaseRefs: ['dvt:#3317'],
    proofRef: 'docs/evidence/ED-20260919-union-distinct-end-to-end.md',
    targetConformance: [{ targetId: 'postgres', status: 'mapped' }],
    visualExposure: { status: 'exposed' },
  },
  {
    entryIds: [
      standardId('relation', 'substrait.SetRel', 'SetOp.SET_OP_INTERSECTION_MULTISET'),
      standardId('relation', 'substrait.SetRel', 'SetOp.SET_OP_MINUS_PRIMARY'),
    ],
    useCaseRefs: ['dvt:#3318'],
    proofRef: 'docs/evidence/ED-20260920-intersect-except-distinct-end-to-end.md',
    targetConformance: [{ targetId: 'postgres', status: 'mapped' }],
    visualExposure: { status: 'exposed' },
  },
  {
    entryIds: [
      standardId('relation', 'substrait.SetRel', 'SetOp.SET_OP_INTERSECTION_MULTISET_ALL'),
      standardId('relation', 'substrait.SetRel', 'SetOp.SET_OP_MINUS_PRIMARY_ALL'),
    ],
    useCaseRefs: ['dvt:#3319'],
    proofRef: 'docs/evidence/ED-20260920-intersect-except-all-end-to-end.md',
    targetConformance: [{ targetId: 'postgres', status: 'mapped' }],
    visualExposure: { status: 'exposed' },
  },
  {
    entryIds: [
      standardId('type', 'substrait.Type', 'kind.struct'),
      standardId('expression-form', 'substrait.Expression', 'rex_type.nested'),
    ],
    useCaseRefs: ['dvt:#2771'],
    proofRef: 'packages/@dvt/contracts/test/dvt-substrait-struct-capability.contract.test.ts',
    targetConformance: [{ targetId: 'postgres', status: 'unavailable' }],
    visualExposure: {
      status: 'not-exposed',
      rationale: 'Structured projection is unavailable until the governed vertical slice.',
    },
  },
];

function admissionFor(
  entry: DvtSubstraitStandardCapabilityV1,
  group: SupportedCapabilityGroup
): DvtSubstraitStandardAdmissionEvidenceV1 {
  const identityRef = entry.evidenceRefs.find((reference) => reference.startsWith('substrait:'));
  if (identityRef === undefined) throw new Error(`Missing standard evidence for ${entry.entryId}.`);
  return DvtSubstraitStandardAdmissionEvidenceV1Schema.parse({
    kind: 'standard-admission',
    productUseCaseRef: group.useCaseRefs[group.useCaseRefs.length - 1],
    standardIdentityRef: identityRef,
    canonicalFixtureRef: group.proofRef,
    semanticValidationRef: group.proofRef,
    negativeValidationRef: group.proofRef,
    stableIdentity: {
      status: 'proved',
      evidenceRefs: ['docs/evidence/ED-20260903-vtx2-durable-semantic-document.md'],
    },
    targetConformance: group.targetConformance.map((target) => ({
      ...target,
      evidenceRefs: [group.proofRef],
    })),
    visualExposure:
      group.visualExposure.status === 'exposed'
        ? { status: 'exposed', evidenceRefs: [group.proofRef] }
        : group.visualExposure,
  });
}

export function admitDvtSubstraitStandardCandidatesV1(
  candidates: readonly DvtSubstraitStandardCapabilityV1[]
): DvtSubstraitStandardCapabilityV1[] {
  return candidates.map((entry) => {
    const group = SUPPORTED_CAPABILITY_GROUPS.find(({ entryIds }) =>
      entryIds.includes(entry.entryId)
    );
    return group === undefined
      ? entry
      : DvtSubstraitStandardCapabilityV1Schema.parse({
          ...entry,
          profileStatus: 'supported-profile',
          evidenceRefs: [...entry.evidenceRefs, ...group.useCaseRefs],
          admission: admissionFor(entry, group),
          ...(group.overloadsByEntryId?.[entry.entryId] == null
            ? {}
            : { overloads: group.overloadsByEntryId[entry.entryId] }),
          ...(group.invocationByEntryId?.[entry.entryId] === undefined
            ? {}
            : { invocation: group.invocationByEntryId[entry.entryId] }),
        });
  });
}
