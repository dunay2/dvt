/** Bind the proof's exact selection and a temporary identity to one logical StartRun. */
import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';

import {
  type ExecutionSelection,
  type PlanRef,
  parseExecutionSelection,
  PlanRefSchema,
} from '@dvt/contracts';

const SPEC = 'cypress/e2e/dbt/dbt-airflow-live.cy.ts';
const RUNTIME = {
  DVT_SELECTED_CLOSURE_CYPRESS_RUNTIME: 'native',
  CYPRESS_apiBaseUrl: 'http://127.0.0.1:3300',
  CYPRESS_workspaceTenantId: 'tenant',
  CYPRESS_workspaceProjectId: 'project',
  CYPRESS_workspaceEnvironmentId: 'dev',
};

const SCOPE = {
  tenantId: RUNTIME.CYPRESS_workspaceTenantId,
  projectId: RUNTIME.CYPRESS_workspaceProjectId,
  environmentId: RUNTIME.CYPRESS_workspaceEnvironmentId,
  targetAdapter: 'temporal',
} as const;
const selection = parseExecutionSelection({
  mode: 'explicit',
  nodeIds: ['model.airflow_revenue.revenue'],
});
type Preview = Readonly<{ planRef: PlanRef; selection: ExecutionSelection }>;
export type ProofRequest = Readonly<{
  token: string;
  key: string;
  command: Preview & typeof SCOPE;
}>;

type ProofRuntime = Readonly<{ spec: string; env: NodeJS.ProcessEnv }>;
function selectedRuntime({ spec, env }: ProofRuntime): boolean {
  return spec === SPEC && Object.entries(RUNTIME).every(([name, value]) => env[name] === value);
}

function proofToken(runtime: ProofRuntime): string {
  const { CYPRESS_apiBearerToken: token = '', CYPRESS_postgresTargetSchema: schema = '' } =
    runtime.env;
  const error = new Error('Invalid Airflow proof runtime');
  if (!selectedRuntime(runtime)) throw error;
  if (!/^dvt_live_selected_closure_\d+_\d+$/u.test(schema)) throw error;
  if (!/^[\w-]+\.[\w-]+\.[\w-]+$/u.test(token)) throw error;
  return token;
}

function hasRef(input: unknown): input is { planRef: unknown } {
  return typeof input === 'object' && input !== null && 'planRef' in input;
}

function proofPreview(input: unknown): Preview {
  const error = new Error('Invalid dbt proof preview');
  if (!hasRef(input)) throw error;
  const ref = PlanRefSchema.safeParse(input.planRef);
  if (!ref.success) throw error;
  const preview = { planRef: ref.data, selection };
  if (!isDeepStrictEqual(input, preview)) throw error;
  return preview;
}

export function airflowProofInput(runtime: ProofRuntime, input: unknown): ProofRequest {
  const token = proofToken(runtime);
  return {
    token,
    key: 'start-run:' + randomUUID(),
    command: { ...proofPreview(input), ...SCOPE },
  };
}
