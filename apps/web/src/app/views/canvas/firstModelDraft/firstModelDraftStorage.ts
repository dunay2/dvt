/** Keep the initial Model name in the current authenticated browser tab. */
const prefix = 'dvt:canvas:first-model:v1:';

export function readFirstModelDraft(address: string): string | null {
  try {
    return window.sessionStorage.getItem(prefix + address);
  } catch {
    return null;
  }
}

export function retainFirstModelDraft(address: string, name: string | null): void {
  try {
    const key = prefix + address;
    if (name == null) window.sessionStorage.removeItem(key);
    else window.sessionStorage.setItem(key, name);
  } catch {
    // The active draft remains in memory when the browser denies session storage.
  }
}
