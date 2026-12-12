import type { DvtSubstraitSemanticDocumentV1 } from '@dvt/contracts';

import type { DvtSubstraitProjectionDraft } from './canvasDvtSubstraitProjectionModel';
import { inspectDvtSubstraitProjectionDraft } from './canvasDvtSubstraitProjectionInspection';
import {
  decodeDvtSubstraitSemanticDocument,
  encodeDvtSubstraitSemanticDocument,
} from './canvasDvtSubstraitSemanticDocument';

export function decodeDvtSubstraitProjectionDocument(input: unknown): DvtSubstraitProjectionDraft {
  return decodeDvtSubstraitSemanticDocument(input);
}

export function encodeDvtSubstraitProjectionDocument(
  draft: DvtSubstraitProjectionDraft
): DvtSubstraitSemanticDocumentV1 {
  if (!inspectDvtSubstraitProjectionDraft(draft).ok) {
    throw new Error('Substrait connected-source projection is invalid.');
  }
  return encodeDvtSubstraitSemanticDocument(draft);
}
