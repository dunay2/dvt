/** Require confirmed publications without adding a logical or physical input. */
import { z } from 'zod';

import { DVT_POSTGRES_MAX_PUBLICATIONS } from '../engine/DvtPostgresRunBindings.v1.js';

const PublicationId = z
  .string()
  .min(1)
  .refine((id) => id === id.trim());

export const RequiredPublicationsSchema = z
  .array(PublicationId)
  .min(1)
  .max(DVT_POSTGRES_MAX_PUBLICATIONS - 1)
  .refine((ids) => new Set(ids).size === ids.length, 'Expected distinct required publications.');

const Requirement = z
  .object({
    publicationId: PublicationId,
    requires: RequiredPublicationsSchema,
  })
  .strict()
  .refine(
    (rule) => !rule.requires.includes(rule.publicationId),
    'A publication cannot require itself.'
  );

export const DvtPublicationRequirementsSchema = z
  .array(Requirement)
  .min(1)
  .refine(
    (rules) => new Set(rules.map((rule) => rule.publicationId)).size === rules.length,
    'Expected one requirement set per publication.'
  );

export type DvtPublicationRequirements = z.infer<typeof DvtPublicationRequirementsSchema>;

export function validatePublicationReferences(
  graph: {
    canvas: { publicationRequirements?: DvtPublicationRequirements | undefined };
    nodeIds: readonly string[];
    nodes: readonly { id: string; pluginId: string; role: string }[];
  },
  ctx: z.RefinementCtx,
  pathPrefix: (string | number)[]
): void {
  const rules = graph.canvas.publicationRequirements;
  if (!rules) return;
  const visible = new Set(graph.nodeIds);
  const publications = new Set(
    graph.nodes
      .filter(
        (node) => node.pluginId === 'dvt' && (node.role === 'transform' || node.role === 'output')
      )
      .map((node) => node.id)
  );
  for (const [index, rule] of rules.entries()) {
    if (
      [rule.publicationId, ...rule.requires].some((id) => !visible.has(id) || !publications.has(id))
    ) {
      ctx.addIssue({
        code: 'custom',
        path: [...pathPrefix, 'canvas', 'publicationRequirements', index],
        message: 'Publication requirements must reference visible DVT publications in this Flow.',
      });
    }
  }
}
