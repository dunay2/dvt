/** Labels for editable field types preserve the native parameters required by the formula compiler. */
import type { Type } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';

import { postgresOutputType } from './postgresOutputType.js';

export function inspectPostgresFieldType(type: Type): string | null {
  if (type.kind.case === 'unbound') return 'unknown';
  const native = postgresOutputType(type);
  return native === 'text' ? 'string' : native;
}
