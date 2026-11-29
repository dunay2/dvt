/** Seed the connected orders model and inspect its persisted output document. */
import { Type_Nullability } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { allocateDvtFieldId, ConnectedSourceRefSchema } from '@dvt/contracts';
import { deriveSubstraitSchemas } from '@dvt/substrait-analysis';

import { projectWorkspaceGraphAuthoringDraftSemanticGraph } from '../../../src/app/services/workspace/workspaceGraphDraftProjection';
import { projectCanonicalNodeToAuthoringNode } from '../../../src/app/views/canvas/canvasDraftAuthoring';
import { createDvtSubstraitProjectionDraft } from '../../../src/app/views/canvas/canvasDvtSubstraitProjection';
import {
  decodeDvtSubstraitSemanticDocument,
  encodeDvtSubstraitSemanticDocument,
} from '../../../src/app/views/canvas/canvasDvtSubstraitSemanticDocument';
import { normalizeProjectCanvasDraft } from '../../../src/app/views/canvas/canvasProjectCanvasLifecycle';
import { stubStatefulCanvasDraftAuthoring } from '../canvasDraftAuthoring';
import { stubE2eJsonApi, waitForE2eApiCall } from '../e2eApiStub';
import {
  E2E_PROJECT_WORKSPACE,
  stubShellBootstrapApis,
  visitWithE2eWorkspaceSession,
} from '../workspaceSession';

import { semanticDocumentFromWrite, semanticWrites } from './persistence';

export function stubConnectedModel(
  publishAllOutputs = false,
  useRelationshipIdLabels = false
): ReturnType<typeof createDvtSubstraitProjectionDraft> {
  stubShellBootstrapApis({
    scopes: ['workspace:graph-draft:view', 'workspace:graph-draft:save'],
  });
  stubE2eJsonApi('GET', '/workspace/context', {
    defaultWorkspace: E2E_PROJECT_WORKSPACE,
    availableWorkspaces: [E2E_PROJECT_WORKSPACE],
  });
  stubE2eJsonApi('GET', '/capabilities', {
    apiVersion: '1.0.0',
    minFrontendVersion: '0.0.1',
    plugins: { dvt: { available: true } },
  });
  const draft = stubStatefulCanvasDraftAuthoring({
    canvasKind: 'transformation',
    columnMapping: true,
    columnMappingNotNullCustomer: true,
  });
  const source = draft.nodes.find((node) => node.id === 'source-orders')!;
  const model = draft.nodes.find((node) => node.id === 'model-orders')!;
  if (useRelationshipIdLabels) {
    source.name = source.id;
    const sink = draft.nodes.find((node) => node.id === 'sink-orders')!;
    sink.name = sink.id;
  }
  const columns = source.metadata!.columns as { name: string; type: string; nullable?: boolean }[];
  const document = createDvtSubstraitProjectionDraft({
    source: {
      nodeId: source.id,
      schema: 'raw',
      table: 'orders',
      sourceRef: ConnectedSourceRefSchema.parse(source.metadata!.connectedSourceRef),
      fields: columns.map((column) => ({ name: column.name, dataType: column.type })),
    },
    targetNodeId: model.id,
    outputs: publishAllOutputs
      ? columns.map((column) => ({
          fieldId: allocateDvtFieldId(),
          name: column.name,
          sourceFieldName: column.name,
        }))
      : [],
  });
  const root = document.plan.relations[0]!.relType;
  if (root.case !== 'root' || root.value.input?.relType.case !== 'project')
    throw new Error('Expected Project root');
  const read = root.value.input.relType.value.input!.relType;
  if (read.case !== 'read') throw new Error('Expected physical Read');
  read.value.baseSchema!.struct!.types.forEach((type, ordinal) => {
    if (columns[ordinal]!.nullable !== false) return;
    if (type.kind.value == null || !('nullability' in type.kind.value))
      throw new Error('Expected nullable physical type');
    type.kind.value.nullability = Type_Nullability.REQUIRED;
  });
  model.metadata = {
    ...model.metadata,
    transformAuthoring: {
      version: 'v1',
      mode: 'substrait',
      semanticDocument: encodeDvtSubstraitSemanticDocument(document),
    },
  };
  const { canonicalNodes } = projectWorkspaceGraphAuthoringDraftSemanticGraph(draft);
  const normalized = normalizeProjectCanvasDraft({
    ...draft,
    nodes: canonicalNodes.map(projectCanonicalNodeToAuthoringNode),
  });
  expect(normalized.nodes.find((node) => node.id === model.id)!.metadata).to.deep.equal(
    model.metadata
  );
  Object.assign(draft, normalized);
  return document;
}

export function visitCanvas(): void {
  visitWithE2eWorkspaceSession('/canvas', {
    onBeforeLoad(window) {
      window.localStorage.setItem(
        'dvt-web-application-language',
        JSON.stringify({ state: { language: 'en' }, version: 0 })
      );
      window.localStorage.setItem(
        'dvt-web-canvas-interaction',
        JSON.stringify({
          state: {
            impactOverlayEnabled: false,
            columnLevelLineageEnabled: true,
            canvasLayouts: {},
          },
          version: 0,
        })
      );
    },
  });
  waitForE2eApiCall('/workspace/graph/draft', 'GET');
}

export function savedOutputNames(index: number): string[] {
  const write = semanticWrites('model-orders')[index]!;
  const document = decodeDvtSubstraitSemanticDocument(
    semanticDocumentFromWrite(write, 'model-orders')
  );
  const { index: relations, schemas } = deriveSubstraitSchemas(document);
  const read = [...relations.relations.values()].find(
    (entry) => entry.relation.relType.case === 'read'
  )!;
  const customerBinding = read.fields.find((field) => field.displayName === 'customer')!;
  const customer = schemas.get(read.binding.relationId)![customerBinding.outputOrdinal]!;
  const customerType = customer.type.kind.value;
  if (customerType == null || !('nullability' in customerType))
    throw new Error('Expected customer nullability');
  expect(customerType.nullability, 'source NN survives inclusion and exclusion').to.equal(
    Type_Nullability.REQUIRED
  );
  return relations.relations
    .get(relations.rootId)!
    .fields.filter((field) => field.parentFieldId == null)
    .sort((left, right) => left.outputOrdinal - right.outputOrdinal)
    .map((field) => field.displayName!);
}
