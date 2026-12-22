/**
 * Owned concern: verify linked dbt Model authority across the existing controlled Apply protocol.
 * @baseline ADR-0064 / ADR-0069: a producer reference retains file authority and stable field identity.
 * @decision Seed an unplaced registry definition and inspect the actual UI-emitted save.
 * @consequence Cancel cannot publish a definition, and reopening cannot replace dbt with copied SQL.
 * @version 1.0.0
 */
import {
  allocateDvtFieldId,
  allocateDvtRelationId,
  ConnectedSourceRefSchema,
  DbtProjectGraphProjectionSchema,
  DvtRelationalAuthoringDraftV1Schema,
  readWorkspaceDbtModelReference,
  WorkspaceDbtModelReferenceSchema,
  WorkspaceGraphDraftSaveRequestSchema,
  type WorkspaceGraphAuthoringNode,
  type DbtProjectGraphProjection,
  type ConnectionRef,
} from '@dvt/contracts';
import { jcsCanonicalize } from '@dvt/crypto';

import {
  canvasDbtModelDefinitionId,
  createCanvasDbtModelDefinition,
} from '../../src/app/views/canvas/canvasDbtModelReference';
import {
  dbtModelProjection,
  observedModelAnalysis,
} from '../../src/app/views/canvas/canvasDbtModelReference.test-fixtures';
import { normalizeProjectCanvasDraft } from '../../src/app/views/canvas/canvasProjectCanvasLifecycle';

import { getE2eApiCalls, stubE2eJsonApi } from './e2eApiStub';
import { stubWorkbenchScenario } from './relationalWorkbench/scenario';

export type DbtCompositionSeed = Readonly<{
  definitionId: string;
  definitionFingerprint: string;
  originalIds: ReadonlySet<string>;
  receiverName: string;
}>;

export type DiscoveredDbtCompositionSeed = Omit<DbtCompositionSeed, 'definitionFingerprint'> &
  Readonly<{ projection: DbtProjectGraphProjection }>;

export function stubDiscoveredDbtComposition(): DiscoveredDbtCompositionSeed {
  const initial = stubWorkbenchScenario('saved-join', { allowFiles: true });
  const source = initial.nodes.find((node) => node.role === 'input')!;
  const sourceRef = ConnectedSourceRefSchema.parse(source.metadata?.connectedSourceRef);
  const { definition, projection } = stubDbtModelPublication(sourceRef.connectionRef);
  return {
    definitionId: definition.id,
    projection,
    originalIds: new Set(initial.nodes.map((node) => node.id)),
    receiverName: initial.nodes.find((node) => node.id === 'join-transform')!.name,
  };
}

export function stubDbtModelPublication(connectionRef: ConnectionRef): Readonly<{
  definition: ReturnType<typeof createCanvasDbtModelDefinition>;
  projection: DbtProjectGraphProjection;
}> {
  const projection = DbtProjectGraphProjectionSchema.parse({
    ...dbtModelProjection,
    executionTarget: {
      ...dbtModelProjection.executionTarget,
      connectionRef,
    },
  });
  stubE2eJsonApi('GET', '/workspace/files', [
    { name: 'dbt_project.yml', path: 'dbt_project.yml', kind: 'file' },
    { name: 'clientes.sql', path: 'models/clientes.sql', kind: 'file' },
  ]);
  stubE2eJsonApi('GET', '/workspace/files/dbt_project.yml', {
    path: 'dbt_project.yml',
    name: 'dbt_project.yml',
    language: 'yaml',
    content: 'name: demo',
    contentSha256: 'c'.repeat(64),
    lastModified: '2026-11-25T00:00:00.000Z',
    authoringAuthority: { kind: 'resolved', binding: projection.authorityBinding },
  });
  stubE2eJsonApi('GET', '/workspace/dbt/graph', projection);
  const definition = createCanvasDbtModelDefinition(projection, 'model.demo.clientes');
  stubE2eJsonApi(
    'GET',
    '/workspace/dbt/analysis/selected-model',
    observedModelAnalysis(readWorkspaceDbtModelReference(definition)!)
  );
  return { definition, projection };
}

export function captureDiscoveredDbtComposition(
  seed: DiscoveredDbtCompositionSeed
): DbtCompositionSeed {
  const calls = getE2eApiCalls('/workspace/graph/draft', 'PUT');
  expect(calls, 'one atomic definition, placement and receiver save').to.have.length(1);
  const saved = WorkspaceGraphDraftSaveRequestSchema.parse(calls[0]!.body).draft;
  const definition = saved.nodes.find((node) => node.id === seed.definitionId)!;
  const reference = WorkspaceDbtModelReferenceSchema.parse(definition.metadata?.dbtModelReference);
  expect(seed.originalIds.has(definition.id), 'definition did not exist before Apply').to.equal(
    false
  );
  expect(
    saved.nodes.filter((node) => !seed.originalIds.has(node.id)),
    'one definition and one placement'
  ).to.have.length(2);
  expect(reference).to.deep.include({
    canvasId: seed.projection.authorityBinding.canvasId,
    uniqueId: 'model.demo.clientes',
    connectionRef: seed.projection.executionTarget!.connectionRef,
  });
  expect(reference.observedOutput?.projectRevisionSha256).to.equal(
    seed.projection.projectRevision.contentSetSha256
  );
  expect(
    reference.fields.map((field) => ({ name: field.name, dataType: field.dataType }))
  ).to.deep.equal(seed.projection.nodes[0]!.columns);
  expect(definition.path).to.equal('models/clientes.sql');
  expect(
    definition.metadata?.transformAuthoring,
    'the registered producer remains file-owned'
  ).to.equal(undefined);
  return {
    ...seed,
    originalIds: new Set([...seed.originalIds, definition.id]),
    definitionFingerprint: jcsCanonicalize(definition),
  };
}

type DbtPlacement = Readonly<{ id: string; name: string }>;

export function stubDbtComposition(placement?: DbtPlacement): DbtCompositionSeed {
  const initial = stubWorkbenchScenario('saved-join');
  const source = initial.nodes.find((node) => node.role === 'input')!;
  const reference = WorkspaceDbtModelReferenceSchema.parse({
    schemaVersion: 'workspace-dbt-model-reference.v1',
    canvasId: 'file-model-owner',
    uniqueId: 'model.demo.clientes',
    connectionRef: ConnectedSourceRefSchema.parse(source.metadata?.connectedSourceRef)
      .connectionRef,
    relationId: allocateDvtRelationId(),
    fields: ['client_id', 'client_name'].map((name) => ({
      fieldId: allocateDvtFieldId(),
      name,
      dataType: 'text',
      nullable: true,
    })),
  });
  const definition: WorkspaceGraphAuthoringNode = {
    id: canvasDbtModelDefinitionId(reference.canvasId, reference.uniqueId),
    name: 'clientes',
    pluginId: 'dvt',
    kind: 'transform',
    role: 'transform',
    status: 'idle',
    tags: [],
    path: 'models/clientes.sql',
    metadata: { dbtModelReference: reference },
  };
  const withDefinition = { ...initial, nodes: [...initial.nodes, definition] };
  Object.assign(
    initial,
    normalizeProjectCanvasDraft(placeDbtModel(withDefinition, definition, placement))
  );
  const analysis = observedModelAnalysis(reference);
  stubE2eJsonApi('GET', '/workspace/dbt/analysis/selected-model', analysis);
  const admittedDefinition = {
    ...definition,
    metadata: {
      dbtModelReference: {
        ...reference,
        observedOutput: analysis.executionSql!.reference.observedOutput,
      },
    },
  };
  return {
    definitionId: definition.id,
    definitionFingerprint: jcsCanonicalize(admittedDefinition),
    originalIds: new Set(initial.nodes.map((node) => node.id)),
    receiverName: initial.nodes.find((node) => node.id === 'join-transform')!.name,
  };
}

function placeDbtModel(
  draft: ReturnType<typeof stubWorkbenchScenario>,
  definition: WorkspaceGraphAuthoringNode,
  placement?: DbtPlacement
): ReturnType<typeof stubWorkbenchScenario> {
  if (placement == null) return draft;
  const { metadata: _metadata, path: _path, ...identity } = definition;
  const instance = { ...identity, ...placement, definitionId: definition.id };
  return {
    ...draft,
    nodes: [...draft.nodes, instance],
    nodeIds: [...draft.nodeIds, instance.id],
    nodePositions: { ...draft.nodePositions, [instance.id]: { x: 65, y: 430 } },
  };
}

export function assertSavedDbtConnection(seed: DbtCompositionSeed, placementId: string): void {
  const draft = assertDbtDefinitionSaved(seed);
  const instance = draft.nodes.find((node) => node.id === placementId);
  expect(instance?.definitionId).to.equal(seed.definitionId);
  expect(instance?.metadata).to.be.undefined;
  expect(instance?.path).to.be.undefined;
  expect(draft.nodeIds).to.include(placementId).and.not.include(seed.definitionId);
  expect(draft.edges.find((edge) => edge.sourceId === placementId)).to.deep.include({
    targetId: 'join-transform',
    relation: 'lineage',
  });
}

export function assertSavedDbtComposition(seed: DbtCompositionSeed): string {
  const saved = assertDbtDefinitionSaved(seed);
  const additions = saved.nodes.filter((node) => !seed.originalIds.has(node.id));
  expect(additions, 'only one linked placement; canceled input was private').to.have.length(1);
  const instance = additions[0]!;
  expect(instance.definitionId).to.equal(seed.definitionId);
  expect(instance.path, 'no copied file authority').to.equal(undefined);
  expect(instance.metadata, 'no copied SQL or semantic document').to.equal(undefined);
  expect(saved.nodeIds).to.include(instance.id);
  const edges = saved.edges.filter((edge) => edge.sourceId === instance.id);
  expect(edges, 'one dependency to the same receiver').to.have.length(1);
  expect(edges[0]).to.deep.include({ targetId: 'join-transform', relation: 'lineage' });
  const receiver = saved.nodes.find((node) => node.id === 'join-transform')!;
  const authoring = DvtRelationalAuthoringDraftV1Schema.parse(
    receiver.metadata?.relationalAuthoringDraft
  );
  const input = authoring.sources.find((item) => item.sourceNodeId === instance.id)!;
  expect(input, 'retained receiver Input').not.to.equal(undefined);
  expect(
    input.semanticDocument.sidecar.relations.some(
      (binding) => binding.producerRef?.nodeId === instance.id
    ),
    'producer identity remains the linked placement'
  ).to.equal(true);
  return instance.id;
}

function assertDbtDefinitionSaved(
  seed: DbtCompositionSeed
): ReturnType<typeof stubWorkbenchScenario> {
  const calls = getE2eApiCalls('/workspace/graph/draft', 'PUT');
  expect(calls, 'one guarded linked-input Apply').to.have.length(1);
  const saved = WorkspaceGraphDraftSaveRequestSchema.parse(calls[0]!.body).draft;
  const definition = saved.nodes.find((node) => node.id === seed.definitionId);
  expect(
    jcsCanonicalize(definition),
    'same complete file definition and field identities'
  ).to.equal(seed.definitionFingerprint);
  return saved;
}
