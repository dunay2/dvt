/** Compare a fresh proposal with the exact IDs displayed when the user confirmed it. */
import {
  DvtTransformAuthoringAuthorityV1Schema,
  type DvtSubstraitAuthoringSidecarV1,
  type ValidWorksheetCanvasModelProposal,
  type WorkspaceGraphDraftSaveRequest,
} from '@dvt/contracts';
import { jcsCanonicalize, sha256HexUtf8 } from '@dvt/crypto';

function bindings(draft: WorkspaceGraphDraftSaveRequest['draft'], id: string) {
  const node = draft.nodes.find((n) => n.id === id);
  const authority = DvtTransformAuthoringAuthorityV1Schema.safeParse(
    node?.metadata?.['transformAuthoring']
  );
  return authority.success ? authority.data.semanticDocument.sidecar : undefined;
}

function bindRelations(
  fresh: DvtSubstraitAuthoringSidecarV1,
  confirmed: DvtSubstraitAuthoringSidecarV1,
  fieldKey: (key: string) => string
) {
  const ids = new Map(
    fresh.relations.map((r, i) => [r.relationId, confirmed.relations[i]?.relationId])
  );
  const relationKey = (key: string) => ids.get(key) ?? key;
  for (const relation of fresh.relations) {
    relation.relationId = relationKey(relation.relationId);
    if (relation.authoringOwnerRelationId)
      relation.authoringOwnerRelationId = relationKey(relation.authoringOwnerRelationId);
    for (const binding of relation.producerRef?.fields ?? []) {
      binding.fieldId = fieldKey(binding.fieldId);
    }
  }
  return relationKey;
}

function bindFields(
  fresh: DvtSubstraitAuthoringSidecarV1,
  confirmed: DvtSubstraitAuthoringSidecarV1
) {
  const fields = new Map(fresh.fields.map((f, i) => [f.fieldId, confirmed.fields[i]?.fieldId]));
  const fieldKey = (key: string) => fields.get(key) ?? key;
  const relationKey = bindRelations(fresh, confirmed, fieldKey);
  for (const field of fresh.fields) {
    field.fieldId = fieldKey(field.fieldId);
    field.relationId = relationKey(field.relationId);
    if (field.parentFieldId) field.parentFieldId = fieldKey(field.parentFieldId);
    if (field.sourceFieldId) field.sourceFieldId = fieldKey(field.sourceFieldId);
    if (field.operandFieldIds) field.operandFieldIds = field.operandFieldIds.map(fieldKey);
  }
  return fieldKey;
}

// Preserve external producer IDs, plan bytes, SQL, display names and source references.
export function matchesConfirmedProposal(
  { proposalSha256: _fresh, ...body }: ValidWorksheetCanvasModelProposal,
  request: WorkspaceGraphDraftSaveRequest
) {
  const fresh = bindings(body.draft, body.modelId),
    confirmed = bindings(request.draft, body.modelId);
  if (!fresh || !confirmed) return false;
  const fieldKey = bindFields(fresh, confirmed);
  const columns = body.columns.map((col) => ({ ...col, id: fieldKey(col.id) }));
  const draft = withConfirmedIdentities(body, fresh);
  if (jcsCanonicalize(draft) !== jcsCanonicalize(request.draft)) return false;
  const digest = sha256HexUtf8(jcsCanonicalize({ ...body, columns, draft }));
  return (
    request.idempotencyKey === 'worksheet-canvas-model:' + digest &&
    jcsCanonicalize(body.scope) === jcsCanonicalize(request.scope)
  );
}

function withConfirmedIdentities(
  { draft, modelId, canvasId }: Omit<ValidWorksheetCanvasModelProposal, 'proposalSha256'>,
  sidecar: DvtSubstraitAuthoringSidecarV1
) {
  const copy = globalThis.structuredClone(draft);
  for (const group of [copy, ...(copy.canvases ?? [])]) {
    if (group.canvas.id !== canvasId) continue;
    const target = group.nodes.find((n) => n.id === modelId);
    if (!target?.metadata) continue;
    const authority = DvtTransformAuthoringAuthorityV1Schema.parse(
      target.metadata['transformAuthoring']
    );
    target.metadata['transformAuthoring'] = {
      ...authority,
      semanticDocument: { ...authority.semanticDocument, sidecar },
    };
  }
  return copy;
}
