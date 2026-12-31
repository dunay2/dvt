/** Validate the reviewed revision and the optional project intent on a file commit. */
import type { FastifyReply } from 'fastify';
import { z } from 'zod';

import type { CommitWorkspaceFileVersionInput } from '../../application/ports/workspaceFileHistory.js';

import { HTTP_ERROR_REASON } from './httpErrorReasonCatalog.js';
import { httpErrorTranslation } from './httpErrorTranslation.js';
import { badRequestIssue } from './routeParseIssue.js';

const projectReview = z
  .object({
    expectedHead: z
      .string()
      .regex(/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/)
      .nullable(),
  })
  .strict()
  .optional();
const commitSchema = z.object({
  expectedContentSha256: z.string().regex(/^[a-f0-9]{64}$/),
  dbtProject: projectReview,
  message: z
    .string()
    .max(200)
    .regex(/^[^\p{Cc}\p{Zl}\p{Zp}]*$/u)
    .trim()
    .optional(),
});

export function parseVersionCommitBody(
  body: unknown,
  reply: FastifyReply
): Pick<
  CommitWorkspaceFileVersionInput,
  'expectedContentSha256' | 'message' | 'dbtProject'
> | null {
  const review = commitSchema.safeParse(body);
  if (!review.success) {
    const field = review.error.issues[0]?.path[0];
    const target = field === 'message' || field === 'dbtProject' ? field : 'expectedContentSha256';
    const reason =
      target === 'message'
        ? HTTP_ERROR_REASON.invalidWorkspaceFileCommitMessage
        : HTTP_ERROR_REASON.invalidWorkspaceFileRevision;
    httpErrorTranslation.respond(
      reply,
      httpErrorTranslation.parse.issue(badRequestIssue(reason, { target }))
    );
    return null;
  }
  const { expectedContentSha256, message, dbtProject } = review.data;
  return {
    expectedContentSha256,
    ...(message ? { message } : {}),
    ...(dbtProject ? { dbtProject } : {}),
  };
}
