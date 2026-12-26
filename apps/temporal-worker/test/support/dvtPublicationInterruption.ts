/** Test worker only. Terminate after TF has committed, before its result can reach Temporal. */
import { DvtPostgresPluginRunner } from '@dvt/temporal-dvt-postgres-plugin';

const publish = DvtPostgresPluginRunner.prototype.execute;
DvtPostgresPluginRunner.prototype.execute = async function (input) {
  const result = await publish.call(this, input);
  if (input.step.stepId === 'tf' && result.status === 'COMPLETED') process.exit(81);
  return result;
};
