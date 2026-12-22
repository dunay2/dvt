/** Decode workspace mutation preconditions before handing them to the application. */
import { z } from 'zod';

import type {
  DeleteWorkspaceFileContentInput,
  SaveWorkspaceFileContentInput,
} from '../../application/ports/workspaceFiles.js';

import { HTTP_ERROR_REASON } from './httpErrorReasonCatalog.js';
import { badRequestIssue, type RouteParseResult } from './routeParseIssue.js';

const contentRevision = z.object({
  kind: z.literal('content_sha256'),
  value: z.string().regex(/^[a-f0-9]{64}$/),
});
const savePrecondition = z.union([z.object({ kind: z.literal('absent') }), contentRevision]);
const removePrecondition = z.object({ expectedRevision: contentRevision.strict() }).strict();

type SaveBody = Omit<SaveWorkspaceFileContentInput, 'path'>;
type RemoveBody = Omit<DeleteWorkspaceFileContentInput, 'path'>;

function invalidRevision(): RouteParseResult<never> {
  return {
    ok: false,
    issue: badRequestIssue(HTTP_ERROR_REASON.invalidWorkspaceFileRevision, {
      target: 'expectedRevision',
    }),
  };
}

export function parseViewRemoval(body: unknown): RouteParseResult<RemoveBody> {
  const parsed = removePrecondition.safeParse(body);
  return parsed.success ? { ok: true, value: parsed.data } : invalidRevision();
}

export function parseSaveWorkspaceFileContentBody(
  body: Readonly<{ content?: unknown; expectedRevision?: unknown }> | undefined
): RouteParseResult<SaveBody> {
  if (typeof body?.content !== 'string')
    return {
      ok: false,
      issue: badRequestIssue(HTTP_ERROR_REASON.invalidWorkspacePath, { target: 'content' }),
    };
  const parsed = savePrecondition.safeParse(body.expectedRevision);
  if (!parsed.success) return invalidRevision();
  return { ok: true, value: { content: body.content, expectedRevision: parsed.data } };
}
