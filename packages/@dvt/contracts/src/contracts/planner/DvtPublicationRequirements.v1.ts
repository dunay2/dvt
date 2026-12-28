/**
 * Require confirmed publications without adding a logical or physical input.
 * @baseline ADR-0003: The engine owns execution dependencies.
 * @baseline ADR-0066: PostgreSQL publication targets have stable identities.
 * @decision Validate distinct publication prerequisites without introducing additional table reads.
 * @version 1.0.0
 */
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

export const DvtPublicationStagesSchema = z
  .array(z.array(PublicationId).min(1))
  .min(1)
  .refine((stages) => {
    const ids = stages.flat();
    return ids.length <= DVT_POSTGRES_MAX_PUBLICATIONS && new Set(ids).size === ids.length;
  }, 'Expected at most three distinct staged publications.');

export type DvtPublicationStages = z.infer<typeof DvtPublicationStagesSchema>;

type Policy = {
  publicationRequirements?: DvtPublicationRequirements | undefined;
  publicationStages?: DvtPublicationStages | undefined;
};

/** Resolve the same execution dependencies for plan review, preview and admission. */
export function effectivePublicationRequirements(
  policy: Policy | undefined
): DvtPublicationRequirements | undefined {
  const rules = policy?.publicationRequirements;
  const stages = policy?.publicationStages;
  if (!stages || stages.length < 2) return rules;
  const byId = new Map((rules ?? []).map((rule) => [rule.publicationId, rule.requires]));
  const earlier = [...stages[0]!];
  for (const stage of stages.slice(1)) {
    for (const id of stage) {
      byId.set(id, [...new Set([...(byId.get(id) ?? []), ...earlier])].sort());
    }
    earlier.push(...stage);
  }
  return Array.from(byId, ([publicationId, requires]) => ({ publicationId, requires }));
}

export function validatePublicationReferences(
  graph: {
    canvas: Policy;
    nodeIds: readonly string[];
    nodes: readonly { id: string; pluginId: string; role: string }[];
  },
  ctx: z.RefinementCtx,
  pathPrefix: (string | number)[]
): void {
  const { publicationRequirements, publicationStages } = graph.canvas;
  if (!publicationRequirements && !publicationStages) return;
  const visible = new Set(graph.nodeIds);
  const publications = new Set(
    graph.nodes
      .filter(
        (node) => node.pluginId === 'dvt' && (node.role === 'transform' || node.role === 'output')
      )
      .map((node) => node.id)
  );
  const staged = publicationStages?.flat() ?? [];
  if (staged.some((id) => !visible.has(id) || !publications.has(id))) {
    ctx.addIssue({
      code: 'custom',
      path: [...pathPrefix, 'canvas', 'publicationStages'],
      message: 'Stages must reference visible DVT publications in this Flow.',
    });
  }
  for (const [index, rule] of (publicationRequirements ?? []).entries()) {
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
