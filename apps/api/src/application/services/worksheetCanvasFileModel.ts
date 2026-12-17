/** Retain the identity and verified PostgreSQL output of a worksheet's file Model dependency. */
import {
  hasSameDbtModelOutput,
  hasSameDbtModelOutputFields,
  hasSameDbtModelFieldDeclarations,
  readWorkspaceDbtModelReference,
  workspaceNodeDefinitionId,
  WorkspaceDbtModelReferenceSchema,
  type WorkspaceDbtModelOutputObservation,
  type WorkspaceDbtModelReference,
  type WorkspaceGraphAuthoringDraft,
  type WorkspaceGraphAuthoringNode,
} from '@dvt/contracts';
import { jcsCanonicalize, sha256HexUtf8 } from '@dvt/crypto';
import { resolvePostgresWorkspaceNodeInstances } from '@dvt/postgres-projection';

import { CanvasModelSqlUnavailableError } from '../ports/canvasModelSql.js';

import { nextWorksheetCardPosition } from './worksheetCanvasLayout.js';
import { replaceActiveCanvas } from './worksheetCanvasModelDraft.js';

function fileModelIdentity(reference: WorkspaceDbtModelReference | undefined) {
  if (!reference) return null;
  return jcsCanonicalize({
    canvasId: reference.canvasId,
    uniqueId: reference.uniqueId,
    connection: reference.connectionRef,
  });
}

function existingWorksheetFileModel(
  draft: WorkspaceGraphAuthoringDraft,
  reference: WorkspaceDbtModelReference
) {
  const identity = fileModelIdentity(reference);
  const matching = resolvePostgresWorkspaceNodeInstances(draft.nodes).filter(
    (node) => fileModelIdentity(readWorkspaceDbtModelReference(node)) === identity
  );
  if (!matching.length) return;
  const owners = new Set(matching.map((node) => workspaceNodeDefinitionId(node) ?? node.id));
  if (owners.size !== 1) throw new CanvasModelSqlUnavailableError('ambiguous_reference');
  const node = matching.find((node) => draft.nodeIds.includes(node.id)) ?? matching[0]!;
  if (
    !hasSameDbtModelFieldDeclarations(
      readWorkspaceDbtModelReference(node)!.fields,
      reference.fields
    )
  )
    throw new CanvasModelSqlUnavailableError('stale_context');
  return node;
}

export function appendWorksheetFileModel(
  draft: WorkspaceGraphAuthoringDraft,
  reference: WorkspaceDbtModelReference
): Readonly<{ draft: WorkspaceGraphAuthoringDraft; node: WorkspaceGraphAuthoringNode }> {
  const existing = existingWorksheetFileModel(draft, reference);
  if (existing != null) return { draft, node: existing };
  const id = 'dbt_model_' + sha256HexUtf8(jcsCanonicalize(reference)).slice(0, 24);
  if (draft.nodes.some((node) => node.id === id))
    throw new CanvasModelSqlUnavailableError('invalid_model');
  const node: WorkspaceGraphAuthoringNode = {
    id,
    name: reference.uniqueId,
    pluginId: 'dvt',
    kind: 'dvt:transform',
    role: 'transform',
    status: 'idle',
    tags: ['model'],
    metadata: { dbtModelReference: reference },
  };
  return {
    node,
    draft: replaceActiveCanvas(draft, [...draft.nodes, node], draft.edges, [...draft.nodeIds, id], {
      ...draft.nodePositions,
      [id]: nextWorksheetCardPosition(draft),
    }),
  };
}

/** A new selection must resolve the owner's declaration against the current protected producer. */
export function worksheetFileModelForSelection(
  node: WorkspaceGraphAuthoringNode
): WorkspaceGraphAuthoringNode {
  const reference = readWorkspaceDbtModelReference(node)!;
  const { observedOutput, ...declaration } = reference;
  if (observedOutput === undefined) return node;
  return { ...node, metadata: { ...node.metadata, dbtModelReference: declaration } };
}

function assertSelectedOutput(
  selected: WorkspaceDbtModelOutputObservation | undefined,
  observed: WorkspaceDbtModelOutputObservation
): void {
  if (selected == null) return;
  if (
    selected.analysisSha256 !== observed.analysisSha256 ||
    !hasSameDbtModelOutput(selected, observed)
  )
    throw new CanvasModelSqlUnavailableError('stale_context');
}

export function bindWorksheetFileModelOutput(
  { draft, node }: ReturnType<typeof appendWorksheetFileModel>,
  requested: WorkspaceDbtModelReference,
  observed: WorkspaceDbtModelOutputObservation | undefined
): WorkspaceGraphAuthoringDraft {
  if (observed == null) throw new CanvasModelSqlUnavailableError('input_unavailable');
  assertSelectedOutput(requested.observedOutput, observed);
  const reference = readWorkspaceDbtModelReference(node)!;
  if (reference.observedOutput && !hasSameDbtModelOutputFields(reference.observedOutput, observed))
    throw new CanvasModelSqlUnavailableError('stale_context');
  const bound = WorkspaceDbtModelReferenceSchema.parse({ ...reference, observedOutput: observed });
  const ownerId = workspaceNodeDefinitionId(node) ?? node.id;
  const nodes = draft.nodes.map((item) =>
    item.id === ownerId
      ? { ...item, metadata: { ...item.metadata, dbtModelReference: bound } }
      : item
  );
  return replaceActiveCanvas(draft, nodes, draft.edges, draft.nodeIds, draft.nodePositions);
}
