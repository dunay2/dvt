/** Apply a specific authoring admission before encoding the shared document. */
import type { DvtSubstraitSemanticDocumentV1 } from '@dvt/contracts';

import {
  decodeDvtSubstraitSemanticDocument,
  encodeDvtSubstraitSemanticDocument,
  type DvtSubstraitSemanticDraft,
} from './canvasDvtSubstraitSemanticDocument';

export { decodeDvtSubstraitSemanticDocument as decodeDvtSubstraitSemanticDraft };

export function encodeDvtSubstraitSemanticDraft(
  draft: DvtSubstraitSemanticDraft,
  isValid: (candidate: DvtSubstraitSemanticDraft) => boolean,
  invalidMessage: string
): DvtSubstraitSemanticDocumentV1 {
  if (!isValid(draft)) throw new Error(invalidMessage);
  return encodeDvtSubstraitSemanticDocument(draft);
}
