/** Try complete SELECT blocks after admission, before introducing per-operator ranges. */
import type { SubstraitDocument, SubstraitSchemas } from '@dvt/substrait-analysis';

import { directRead } from './directRead.js';
import { groupedSelect } from './groupedSelect.js';
import type { BoundSelect } from './scope.js';
import type { SelectTarget } from './selectSource.js';

export function singleSelect(
  document: SubstraitDocument,
  analysis: SubstraitSchemas,
  target: SelectTarget
): BoundSelect | undefined {
  if (document.plan.relations.length !== 1) return;
  return directRead(analysis, target) ?? groupedSelect(document, analysis, target);
}
