/**
 * Public project administration contract for a verified GitHub App repository binding.
 *
 * @baseline ADR-0062: Server-owned granted workspace context and default
 * @decision The server verifies the GitHub installation and repository within the granted project.
 * @consequence The client submits repository identifiers and the expected binding revision.
 * @version 1.0.0
 */
import { z } from 'zod';

export function isGitHubId(id: string): boolean {
  return /^[1-9]\d{0,15}$/u.test(id) && Number.isSafeInteger(Number(id));
}
const GitHubIdSchema = z.string().refine(isGitHubId);
const branch = z
  .string()
  .min(1)
  .max(255)
  .refine((value) => value !== '.' && !value.includes('..') && !/[\p{Cc}\s]/u.test(value));
const revision = z.number().int().nonnegative();

export const BindProjectGitHubRepositorySchema = z
  .object({
    installationId: GitHubIdSchema,
    repositoryId: GitHubIdSchema,
    branch,
    expectedRevision: revision,
  })
  .strict();

export const ProjectGitHubBindingSchema = z
  .object({
    installationId: GitHubIdSchema,
    repositoryId: GitHubIdSchema,
    fullName: z.string().min(1),
    branch,
    revision: revision.positive(),
  })
  .strict();

export const ProjectGitHubBindingStateSchema = z
  .object({
    configured: z.boolean(),
    canManage: z.boolean(),
    installations: z.array(GitHubIdSchema),
    binding: ProjectGitHubBindingSchema.nullable(),
  })
  .strict();

export const GitHubRepositoriesPageSchema = z
  .object({
    repositories: z.array(
      z.object({ id: GitHubIdSchema, fullName: z.string().min(1), defaultBranch: branch })
    ),
    nextPage: z.number().int().positive().nullable(),
  })
  .strict();

export type BindProjectGitHubRepository = z.infer<typeof BindProjectGitHubRepositorySchema>;
export type ProjectGitHubBinding = z.infer<typeof ProjectGitHubBindingSchema>;
export type ProjectGitHubBindingState = z.infer<typeof ProjectGitHubBindingStateSchema>;
export type GitHubRepositoriesPage = z.infer<typeof GitHubRepositoriesPageSchema>;
