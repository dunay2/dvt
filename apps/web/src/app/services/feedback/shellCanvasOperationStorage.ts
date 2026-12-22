/** Keep attributed Canvas operations available when the browser reloads the Shell. */
import { z } from 'zod';

import type { ShellFeedbackEntry } from '../../ports/shellFeedback';

export const SHELL_FEEDBACK_HISTORY_LIMIT = 100;
const storageKey = 'dvt:shell-canvas-operations:v1';
const operationEntry = z.object({
  id: z.number().int().positive(),
  severity: z.enum(['success', 'error']),
  message: z.string(),
  recordedAt: z.string().datetime(),
  operation: z.object({
    action: z.enum(['create', 'open', 'close', 'delete']),
    title: z.string(),
    principalId: z.string().min(1),
  }),
});
const operationHistory = z.array(
  z.tuple([z.string(), z.array(operationEntry).max(SHELL_FEEDBACK_HISTORY_LIMIT)])
);

export function readShellCanvasOperations(): Map<string, readonly ShellFeedbackEntry[]> {
  try {
    const raw = sessionStorage.getItem(storageKey);
    if (raw == null) return new Map();
    const decoded = operationHistory.safeParse(JSON.parse(raw));
    return new Map(decoded.success ? decoded.data : []);
  } catch {
    return new Map();
  }
}

export function storeShellCanvasOperations(
  entries: ReadonlyMap<string, readonly ShellFeedbackEntry[]>
): void {
  try {
    if (entries.size === 0) {
      sessionStorage.removeItem(storageKey);
      return;
    }
    const operations = [...entries].flatMap(([scope, history]) => {
      const attributed = history.filter((entry) => entry.operation != null);
      return attributed.length > 0 ? [[scope, attributed]] : [];
    });
    sessionStorage.setItem(storageKey, JSON.stringify(operations));
  } catch {
    // The active Shell can still show the operation when browser storage is unavailable.
  }
}
