/** Interpret saved native Git objects in the current Flow, preserving outgoing lineage. */
import { z } from 'zod';
import { documents, modelPath, projectPath, type Document } from './modelVersionTargets';
import {
  isWorkspaceNativeModel,
  WorkspaceGraphAuthoringDraftSchema,
  WorkspaceGraphAuthoringNodeSchema,
  WorkspaceGraphAuthoringEdgeSchema,
  type WorkspaceGraphAuthoringDraft as Draft,
} from '@dvt/contracts';
import { flowViewName } from '../flowViews/flowView';

const scopeSchema = z
  .object({ tenantId: z.string(), projectId: z.string(), environmentId: z.string() })
  .strict();
const header = z.object({ version: z.literal(1), scope: scopeSchema });
const project = header
  .extend({
    revision: z.string().min(1),
    draft: WorkspaceGraphAuthoringDraftSchema,
    views: z.record(
      z.string().refine((path) => !!flowViewName(path)),
      z.string()
    ),
  })
  .strict();
const model = header
  .extend({
    canvasId: z.string().min(1),
    node: WorkspaceGraphAuthoringNodeSchema,
    inputs: z.array(WorkspaceGraphAuthoringEdgeSchema),
  })
  .strict();
type Model = z.infer<typeof model>;
function updateDocument<T extends Document>(doc: T, archive: Model): T {
  const { node, inputs } = archive;
  const current = doc.nodes.find((item) => item.id === node.id);
  if (!current || !isWorkspaceNativeModel(current)) throw new Error('Missing model');
  if (!isWorkspaceNativeModel(node) || current.definitionId !== node.definitionId)
    throw new Error('Model mismatch');
  validateInputs(doc, archive);
  return {
    ...doc,
    nodes: doc.nodes.map((item) => (item.id === node.id ? node : item)),
    edges: [...doc.edges.filter((edge) => edge.targetId !== node.id), ...inputs],
  };
}
function validateInputs(doc: Document, { node, inputs }: Model) {
  const ids = new Set(doc.nodes.map((item) => item.id));
  if (inputs.some((edge) => edge.targetId !== node.id || !ids.has(edge.sourceId)))
    throw new Error('Input mismatch');
}
function replaceModel(draft: Draft, archive: Model, path: string) {
  const { canvasId, node } = archive;
  if (modelPath(canvasId, node.id) !== path) throw new Error('Path mismatch');
  const doc = documents(draft).find(
    (item) => (item.canvas.id ?? draft.activeCanvasId) === canvasId
  );
  if (!doc) throw new Error('Missing Flow');
  const active = (draft.activeCanvasId ?? draft.canvas.id) === canvasId;
  const next = active ? updateDocument(draft, archive) : draft;
  const canvases = draft.canvases?.map((item) =>
    item === doc ? updateDocument(item, archive) : item
  );
  const current = {
    node: doc.nodes.find((item) => item.id === node.id),
    inputs: doc.edges.filter((edge) => edge.targetId === node.id),
  };
  return {
    draft: WorkspaceGraphAuthoringDraftSchema.parse({ ...next, canvases }),
    current,
    original: { node, inputs: archive.inputs },
    views: {},
  };
}
type Read = Readonly<{
  scope: z.infer<typeof scopeSchema>;
  draft: Draft;
  path: string;
  content: string;
}>;
export function readNativeVersion({ scope, draft, path, content }: Read) {
  const raw: unknown = JSON.parse(content);
  const saved = header.parse(raw).scope;
  if (
    (['tenantId', 'projectId', 'environmentId'] as const).some((key) => saved[key] !== scope[key])
  )
    throw new Error('Project mismatch');
  if (path !== projectPath) return replaceModel(draft, model.parse(raw), path);
  const archive = project.parse(raw);
  return { draft: archive.draft, current: draft, original: archive.draft, views: archive.views };
}
