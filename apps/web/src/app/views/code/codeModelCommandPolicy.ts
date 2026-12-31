/** Resolve Code actions for a current file plan. Receipt recovery can never request a preview. */
import type { observeCodeFilePlan, prepareCodeFileModel } from './codeFileModelPlan';

type Model = ReturnType<typeof prepareCodeFileModel>;
type Admission = Parameters<typeof observeCodeFilePlan>[1];

export function codeModelCommandPolicy({
  model,
  admission,
  readiness,
  synchronized,
  canPlan,
  idle,
  recovering,
}: Readonly<{
  model: Model;
  admission: Admission;
  readiness: ReturnType<typeof observeCodeFilePlan>;
  synchronized: boolean;
  canPlan: boolean;
  idle: boolean;
  recovering: boolean;
}>) {
  const available = canPlan && model.graph.canPlanGraph && model.parameters !== null;
  const parameterized = Boolean(model.parameters?.length);
  const canCompile = available && synchronized && idle && !recovering;
  const compileForExecution = parameterized && !recovering;
  const canExecute = compileForExecution
    ? canCompile && admission.allowed
    : synchronized && idle && readiness.status === 'ready';

  return { available, parameterized, canCompile, compileForExecution, canExecute };
}
