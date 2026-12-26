/** Derive mandatory predecessors and validate one edit against the active Flow. */
import {
  DVT_POSTGRES_MAX_PUBLICATIONS,
  effectivePublicationRequirements,
  type WorkspaceGraphAuthoringCanvasDocument,
} from '@dvt/contracts';

export type FlowRequirements = WorkspaceGraphAuthoringCanvasDocument['publicationRequirements'];
export type FlowStages = WorkspaceGraphAuthoringCanvasDocument['publicationStages'];
export type StageChange = Readonly<{ kind: 'stage'; publicationId: string; stage: number }>;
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
  const effective = effectivePublicationRequirements(canvas);
  if (change.required && requirementConflict(effective, [], publicationId, change.predecessorId))
    return null;
  const next = (rules ?? []).filter((rule) => rule.publicationId !== publicationId);
  if (requires.length) next.push({ publicationId, requires });
  return next.length ? { ...document, publicationRequirements: next } : document;
}

export function assignStage(stages: FlowStages, change: StageChange): string[][] {
  const { publicationId, stage } = change;
  const groups = Array.from({ length: DVT_POSTGRES_MAX_PUBLICATIONS }, (_, index) =>
    (stages?.[index] ?? []).filter((id) => id !== publicationId)
  );
  if (stage > 0) groups[stage - 1]!.push(publicationId);
  return groups.filter((group) => group.length);
}

export function stageConflict(
  policy: Pick<
    WorkspaceGraphAuthoringCanvasDocument,
    'publicationRequirements' | 'publicationStages'
  >,
  outputs: readonly FlowOutput[]
): 'cycle' | 'limit' | undefined {
  const rules = effectivePublicationRequirements(policy);
  for (const rule of rules ?? []) {
    for (const parent of rule.requires) {
      const conflict = requirementConflict(rules, outputs, rule.publicationId, parent);
      if (conflict) return conflict;
    }
  }
  return undefined;
}

export function editStage(
  canvas: WorkspaceGraphAuthoringCanvasDocument & { id: string },
  change: StageChange
): (WorkspaceGraphAuthoringCanvasDocument & { id: string }) | null {
  const { stage, publicationId } = change;
  if (!Number.isInteger(stage) || stage < 0 || stage > DVT_POSTGRES_MAX_PUBLICATIONS) return null;
  const { publicationStages, ...document } = canvas;
  const current =
    (publicationStages?.findIndex((group) => group.includes(publicationId)) ?? -1) + 1;
  if (stage === current) return null;
  const next = assignStage(publicationStages, change);
  const updated = next.length ? { ...document, publicationStages: next } : document;
  return stageConflict(updated, []) ? null : updated;
}
