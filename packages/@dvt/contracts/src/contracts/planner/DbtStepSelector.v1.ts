/**
 * Owned concern: bind a DBT execution step to its project resource selector.
 *
 * @baseline ADR-0003: Execution Model Sovereignty
 * @baseline ADR-0035: Planner Public Contract Evolution Protocol
 * @decision Carry one bounded dbt selector in the admitted step configuration.
 * @consequence Runtime dispatch resolves the selected dbt resource without inferring it from step identity.
 * @version 1.0.0
 */
import { z } from 'zod';

export const DBT_STEP_SELECTOR_CUSTOM_KEY = 'dbtStepSelector' as const;

const DbtSelectorSchema = z
  .string()
  .min(1)
  .max(512)
  .refine((value) => value === value.trim() && !containsControlCharacter(value));

export const DbtStepSelectorSchema = z
  .object({
    version: z.literal('v1'),
    selector: DbtSelectorSchema,
    uniqueId: DbtSelectorSchema.optional(),
  })
  .strict();

export type DbtStepSelector = z.infer<typeof DbtStepSelectorSchema>;

export type DbtStepSelectorResolution =
  | Readonly<{ status: 'absent' }>
  | Readonly<{ status: 'valid'; target: DbtStepSelector }>
  | Readonly<{ status: 'invalid' }>;

export function resolveDbtStepSelector(stepTypeConfig: unknown): DbtStepSelectorResolution {
  if (!isRecord(stepTypeConfig)) return { status: 'absent' };
  const custom = stepTypeConfig['custom'];
  if (!isRecord(custom) || !(DBT_STEP_SELECTOR_CUSTOM_KEY in custom)) {
    return { status: 'absent' };
  }

  const parsed = DbtStepSelectorSchema.safeParse(custom[DBT_STEP_SELECTOR_CUSTOM_KEY]);
  return parsed.success ? { status: 'valid', target: parsed.data } : { status: 'invalid' };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function containsControlCharacter(value: string): boolean {
  return [...value].some((character) => {
    const codePoint = character.codePointAt(0);
    return codePoint != null && (codePoint <= 31 || codePoint === 127);
  });
}

// A CSV load may replace a relation. It must never fall back to a graph id or a dbt glob.
export function isExactDbtSeedSelector(target: DbtStepSelector): boolean {
  const match = /^seed\.([\w-]+)\.([\w-]+)$/u.exec(target.uniqueId ?? '');
  if (!match) return false;
  const [, pkg, name] = match;
  const prefix = `package:${pkg},resource_type:seed,file:${name}.csv,fqn:${pkg}.`;
  if (!target.selector.startsWith(prefix)) return false;
  const path = target.selector.slice(prefix.length).split('.');
  return path.at(-1) === name && path.every((segment) => /^[\w-]+$/u.test(segment));
}

export function isDbtUnitTestId(id: string): boolean {
  return id.startsWith('unit_test.');
}

function unitTestFqn(selector: string, pkg: string): string[] | undefined {
  const prefix = `package:${pkg},resource_type:unit_test,file:`;
  if (!selector.startsWith(prefix)) return;
  const [file, fqn, extra] = selector.slice(prefix.length).split(',fqn:');
  if (extra !== undefined || !fqn) return;
  if (!/^[\w.-]+\.ya?ml$/u.test(file ?? '')) return;
  const path = fqn.split('.');
  if (path.length < 3 || !path.every((segment) => /^[\w-]+$/u.test(segment))) return;
  return path;
}

export function isExactDbtUnitTestSelector({ uniqueId, selector }: DbtStepSelector): boolean {
  const match = /^unit_test\.([\w-]+)\.([\w-]+)\.([\w-]+)$/u.exec(uniqueId ?? '');
  if (!match) return false;
  const [, pkg, model, name] = match;
  const path = unitTestFqn(selector, pkg!);
  if (!path || path[0] !== pkg) return false;
  return path.at(-2) === model && path.at(-1) === name;
}
