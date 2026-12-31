---
title: Planner Contracts
status: Active
owner: docs
last_reviewed: 2026-02-25
---

# Planner Contracts

ExecutionPlan and planner-related schemas and admission contracts.

## Normative Sources (`@dvt/contracts`)

- `packages/@dvt/contracts/src/contracts/planner/CanvasAuthoringAuthorityBinding.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/CanvasAuthoringFieldPolicy.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/CustomPolicyNamespaceRegistry.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/DbtFileExecutionGraph.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/DbtFileModelCompatibility.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/DbtFileOperation.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/DbtFileResourceSelector.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/DbtProjectGraphProjection.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/DbtStepSelector.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/DvtInputBindings.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/DvtOperationalRejection.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/DvtOperationalWorkload.shared.ts`
- `packages/@dvt/contracts/src/contracts/planner/DvtOperationalWorkload.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/DvtPostgresOutputSchema.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/DvtPublicationRequirements.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/DvtRelationalAuthoringDraft.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/DvtRelationalOperationInputs.ts`
- `packages/@dvt/contracts/src/contracts/planner/DvtSubstraitAuthoringGroup.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/DvtSubstraitAuthoringIdentity.ts`
- `packages/@dvt/contracts/src/contracts/planner/DvtSubstraitBoundedExtension.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/DvtSubstraitCapabilityAdmission.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/DvtSubstraitCapabilityCatalog.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/DvtSubstraitCapabilityCatalogSchema.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/DvtSubstraitCapabilityIdentity.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/DvtSubstraitFieldBindingHierarchy.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/DvtSubstraitFunctionInvocation.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/DvtSubstraitLiteralRow.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/DvtSubstraitLiteralRowValues.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/DvtSubstraitPlanBinary.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/DvtSubstraitPlanFieldPolicy.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/DvtSubstraitPostgresNumeric.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/DvtSubstraitProducerReference.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/DvtSubstraitProductNeeds.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/DvtSubstraitProfile.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/DvtSubstraitReadFieldCoverage.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/DvtSubstraitRelationCommon.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/DvtSubstraitSemanticDocument.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/DvtSubstraitStandardCandidates.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/DvtSubstraitStandardGroups.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/DvtSubstraitStandardSelection.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/DvtSubstraitSupportedCapabilities.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/DvtTransformAuthoringAuthority.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/DvtTransformResultTarget.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/ExecutableSubgraph.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/ExecutionPlan.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/ExecutionSelection.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/HttpJsonArtifactStepTypeConfig.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/IExecutionPlanner.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/index.ts`
- `packages/@dvt/contracts/src/contracts/planner/ObjectFilePostgresDbtBridge.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/ObjectFileToPostgresStepTypeConfig.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/OperationalRejection.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/PlanAdmission.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/PlanAdmissionFinding.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/PlanAdmissionLink.v1.schema.json`
- `packages/@dvt/contracts/src/contracts/planner/PlanAdmissionLink.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/PlanCompileStepTypeConfigs.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/PlanExecutabilityRecord.v1.schema.json`
- `packages/@dvt/contracts/src/contracts/planner/PlanExecutabilityRecord.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/PlanExecutabilityValidation.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/PlanExecutionDecision.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/PlannerInputEnvelopeV1.schema.json`
- `packages/@dvt/contracts/src/contracts/planner/PlannerPolicyClassSet.v2.schema.json`
- `packages/@dvt/contracts/src/contracts/planner/PlannerPolicyVocabulary.v2.ts`
- `packages/@dvt/contracts/src/contracts/planner/PlanPreviewProvenance.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/PlanRecord.v1.schema.json`
- `packages/@dvt/contracts/src/contracts/planner/PlanRecord.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/PlanVersion.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/PolicyMappingTable.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/postgres/DvtPostgresPublicationBoundary.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/postgres/DvtPostgresRelationTarget.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/postgres/DvtPostgresWorkloadConstraints.ts`
- `packages/@dvt/contracts/src/contracts/planner/RunPlanProvenance.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/StepKindRegistry.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/StoredPlanArtifactValidation.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/TransformationFlowPreview.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/WorkspaceDbtModelReference.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/WorkspaceGraphAuthoringCommand.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/WorkspaceGraphAuthoringDraft.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/WorkspaceGraphAuthoringEdgeExecution.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/WorkspaceGraphCardLayout.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/WorkspaceGraphDraft.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/WorkspaceGraphDvtNodeFieldPolicy.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/WorkspaceInstancePublication.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/WorkspaceInstanceSource.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/WorkspaceNodeInstance.v1.ts`
- `packages/@dvt/contracts/src/contracts/planner/WorkspaceNodeInstanceReference.v1.ts`

## Repository-local documents

- [DVT Operational Workload v1](dvt-operational-workload-v1.md)
- [DVT Transform Result Target v1](dvt-transform-result-target-v1.md)
- [Execution selection and executable subgraph v1](execution-selection-and-executable-subgraph-v1.md)
- [Plan store records v1](plan-store-records-v1.md)
- [Workspace graph draft persistence v1](workspace-graph-draft-persistence-v1.md)

## Related

- [Contracts Index](../index.md)
- [Architecture Engine Contracts](../../architecture/components/engine/contracts/README.md)

> This page is auto-generated by `pnpm docs:sync`. Do not edit manually.
