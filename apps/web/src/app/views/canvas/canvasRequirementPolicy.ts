/** Derive mandatory predecessors and validate one edit against the active Flow. */
import {
  DVT_POSTGRES_MAX_PUBLICATIONS,
  type WorkspaceGraphAuthoringCanvasDocument,
} from '@dvt/contracts';

export type FlowRequirements = WorkspaceGraphAuthoringCanvasDocument['publicationRequirements'];
export type RequirementChange = Readonly<{
  kind: 'requirement';
  publicationId: string;
  predecessorId: string;
  required: boolean;
}>;
export type FlowOutput = Readonly<{
  id: string;
  name: string;
  publication?: { modelId: string; connectionId: string; inputs: readonly string[] };
}>;

export function predecessors(
  rules: FlowRequirements,
  roots: readonly string[],
  outputs: readonly FlowOutput[] = []
): string[] {
  const seen = new Set(roots);
  const pending = [...roots];
  for (const id of pending) {
    const required = rules?.find((rule) => rule.publicationId === id)?.requires ?? [];
    const inputs = outputs.find((output) => output.id === id)?.publication?.inputs ?? [];
    for (const parent of [...required, ...inputs]) {
      if (seen.has(parent)) continue;
      seen.add(parent);
      pending.push(parent);
    }
  }
  return pending.slice(roots.length);
}

export function requirementConflict(
  rules: FlowRequirements,
  outputs: readonly FlowOutput[],
  publicationId: string,
  predecessorId: string
): 'cycle' | 'limit' | undefined {
  const parents = predecessors(rules, [predecessorId], outputs);
  if (predecessorId === publicationId || parents.includes(publicationId)) return 'cycle';
  const roots = new Set([
    publicationId,
    ...(rules ?? []).map((rule) => rule.publicationId),
    ...outputs.map((output) => output.id),
  ]);
  for (const root of roots) {
    const existing = predecessors(rules, [root], outputs);
    if (root !== publicationId && !existing.includes(publicationId)) continue;
    const closure = new Set([root, ...existing, predecessorId, ...parents]);
    if (closure.size > DVT_POSTGRES_MAX_PUBLICATIONS) return 'limit';
  }
  return undefined;
}

function updatedPredecessors(rules: FlowRequirements, change: RequirementChange): string[] | null {
  const { publicationId, predecessorId, required } = change;
  const prior = rules?.find((rule) => rule.publicationId === publicationId)?.requires ?? [];
  if (prior.includes(predecessorId) === required) return null;
  if (required && requirementConflict(rules, [], publicationId, predecessorId)) return null;
  return required ? [...prior, predecessorId].sort() : prior.filter((id) => id !== predecessorId);
}

export function editRequirement(
  canvas: WorkspaceGraphAuthoringCanvasDocument & { id: string },
  change: RequirementChange
): (WorkspaceGraphAuthoringCanvasDocument & { id: string }) | null {
  const { publicationRequirements: rules, ...document } = canvas;
  const { publicationId } = change;
  const requires = updatedPredecessors(rules, change);
  if (!requires) return null;
  const next = (rules ?? []).filter((rule) => rule.publicationId !== publicationId);
  if (requires.length) next.push({ publicationId, requires });
  return next.length ? { ...document, publicationRequirements: next } : document;
}
