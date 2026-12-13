/** Only geometry belongs in the workbench preference. Editors own their documents. */
export type WorkbenchLayout = Readonly<{ split: boolean; left: number }>;
export const minimumPane = 25;
const single: WorkbenchLayout = { split: false, left: 50 };

export function workbenchLayoutKey(
  identity: readonly (string | null | undefined)[]
): string | null {
  return identity.every((value) => value?.trim())
    ? 'raven.workbench.layout.v1.' + JSON.stringify(identity)
    : null;
}

function isPaneSize(value: unknown): value is number {
  return typeof value === 'number' && value >= minimumPane && value <= 100 - minimumPane;
}

export function parseWorkbenchLayout(value: string | null): WorkbenchLayout {
  if (!value) return single;
  try {
    const { split, left } = JSON.parse(value);
    return typeof split === 'boolean' && isPaneSize(left) ? { split, left } : single;
  } catch {
    return single;
  }
}

export function readWorkbenchLayout(key: string | null): WorkbenchLayout {
  try {
    return key ? parseWorkbenchLayout(localStorage.getItem(key)) : single;
  } catch {
    return single;
  }
}

export function rememberWorkbenchLayout(
  key: string | null,
  { split, left }: WorkbenchLayout
): void {
  if (!key) return;
  try {
    localStorage.setItem(key, JSON.stringify({ split, left }));
  } catch {
    // A private or full browser store keeps this session's in-memory layout.
  }
}
