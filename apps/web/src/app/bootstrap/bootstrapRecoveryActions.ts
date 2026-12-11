/** Render fatal initialization recovery using the pre-React startup DOM. */
import type { AppBootstrapCopy } from './appBootstrapCopy';

export function renderBootstrapRecovery(detail: string | null, copy: AppBootstrapCopy): void {
  const recovery = document.getElementById('app-loading-recovery');
  if (!recovery) return;
  recovery.hidden = detail == null;
  const retry = recovery.querySelector<HTMLButtonElement>('#app-loading-retry');
  const summary = recovery.querySelector<HTMLElement>('#app-loading-detail-label');
  const diagnostic = recovery.querySelector<HTMLElement>('#app-loading-detail');
  if (retry) {
    retry.textContent = copy.retryLabel;
    retry.onclick = () => globalThis.location.reload();
  }
  if (summary) summary.textContent = copy.technicalDetailLabel;
  if (diagnostic) diagnostic.textContent = detail ?? '';
}
