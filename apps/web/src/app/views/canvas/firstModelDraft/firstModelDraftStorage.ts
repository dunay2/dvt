/** Keep the initial Model and its source selections in the authenticated browser tab. */
import { z } from 'zod';

const oldPrefix = 'dvt:canvas:first-model:v1:';
const prefix = 'dvt:canvas:first-model:v2:';
const draftSchema = z.object({ name: z.string(), sourceIds: z.array(z.string()) });
export type FirstModelDraftContent = Readonly<z.infer<typeof draftSchema>>;

export function readFirstModelDraft(address: string): FirstModelDraftContent {
  try {
    const stored = window.sessionStorage.getItem(prefix + address);
    if (stored != null) return draftSchema.parse(JSON.parse(stored));
    return { name: window.sessionStorage.getItem(oldPrefix + address) ?? '', sourceIds: [] };
  } catch {
    return { name: '', sourceIds: [] };
  }
}

export function retainFirstModelDraft(address: string, draft: FirstModelDraftContent | null): void {
  try {
    const key = prefix + address;
    if (draft == null) window.sessionStorage.removeItem(key);
    else
      window.sessionStorage.setItem(
        key,
        JSON.stringify({ name: draft.name, sourceIds: draft.sourceIds })
      );
    window.sessionStorage.removeItem(oldPrefix + address);
  } catch {
    // The active draft remains in memory when the browser denies session storage.
  }
}
