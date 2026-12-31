/**
 * Bind execution to the exact resource admitted by the file planner.
 * Legacy model, snapshot and data-test adapters can supply a plain selector.
 */
import {
  DBT_BUILD,
  DBT_SOURCE_FRESHNESS,
  DBT_DOCS,
  isExactDbtSourceSelector,
  isExactDbtModelSelector,
  DBT_SEED,
  DBT_TEST,
  isExactDbtSeedSelector,
  isDbtUnitTestId,
  isExactDbtUnitTestSelector,
  resolveDbtStepSelector,
  type DbtStepSelector,
} from '@dvt/contracts';

import type { DbtPluginExecutionInput } from './dbtPluginTypes.js';

const requiredTargets = new Map<string, (target: DbtStepSelector) => boolean>([
  [DBT_SEED, isExactDbtSeedSelector],
  [DBT_SOURCE_FRESHNESS, isExactDbtSourceSelector],
  [DBT_BUILD, isExactDbtModelSelector],
  [DBT_DOCS, isExactDbtModelSelector],
]);

function requiresUnitBinding(stepId: string, target: DbtStepSelector): boolean {
  return isDbtUnitTestId(stepId) || isDbtUnitTestId(target.uniqueId ?? '');
}

function validUnitSelection(stepId: string, kind: string, target: DbtStepSelector): boolean {
  return kind === DBT_TEST && stepId === target.uniqueId && isExactDbtUnitTestSelector(target);
}

function validSelection(stepId: string, kind: string, target: DbtStepSelector): boolean {
  if (requiresUnitBinding(stepId, target)) return validUnitSelection(stepId, kind, target);
  const accepts = requiredTargets.get(kind);
  if (!accepts) return true;
  return stepId === target.uniqueId && accepts(target);
}

export function resolveDbtCommandSelector({
  stepId,
  kind,
  stepTypeConfig,
}: DbtPluginExecutionInput['step']): { selector: string; uniqueId?: string | undefined } {
  const resolution = resolveDbtStepSelector(stepTypeConfig);
  if (resolution.status === 'invalid') throw new Error('DBT_STEP_SELECTOR_INVALID');
  const target: DbtStepSelector =
    resolution.status === 'valid' ? resolution.target : { version: 'v1', selector: stepId };
  if (!validSelection(stepId, kind, target)) throw new Error('DBT_STEP_SELECTOR_INVALID');
  return target;
}
