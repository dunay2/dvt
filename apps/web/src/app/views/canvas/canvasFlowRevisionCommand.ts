/** Persist an explicitly saved or reviewed Flow using the project draft's existing CAS boundary. */
import { createBrowserIdempotencyKey } from '../../services/idempotency/createBrowserIdempotencyKey';
import type { CanvasProjectCanvasLifecycleCommandDto } from './canvasDraftLifecycle.types';
import { confirmedProjectRecord, executeProjectCanvasDraftSave } from './canvasProjectDraftWrite';
import { reviseFlow, type FlowChange } from './flowVersions/flowRevision';

type Request = FlowChange & Readonly<{ revision: string }>;
export type FlowRevisionCommand = (request: Request) => Promise<string | null>;

export async function executeFlowRevision(
  args: CanvasProjectCanvasLifecycleCommandDto,
  request: Request,
  stillCurrent: () => boolean
): Promise<string | null> {
  if (!stillCurrent()) return null;
  const record = confirmedProjectRecord(args, request.revision);
  if (!record) return null;
  const draft = reviseFlow(record.draft, args.currentDraftPayload.nodePositions, request);
  if (!draft) return null;
  return executeProjectCanvasDraftSave(
    args,
    {
      draft,
      expectedRevision: record.revision,
      idempotencyKey: createBrowserIdempotencyKey('canvas-draft'),
    },
    stillCurrent
  );
}
