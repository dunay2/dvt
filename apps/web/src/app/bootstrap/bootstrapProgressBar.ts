/** Owned concern: update the pre-React startup progress meter from a bootstrap snapshot. */
import { BOOTSTRAP_DOM } from './appBootstrapDomContract';
import type { BootstrapProgressSnapshot } from './appBootstrapPresentation';

export function renderBootstrapProgress({ percentage, label }: BootstrapProgressSnapshot): void {
  const root = document.getElementById(BOOTSTRAP_DOM.progressId);
  const meter = root?.querySelector('progress');
  const percent = root?.querySelector(BOOTSTRAP_DOM.progressPercentSelector);
  if (meter) {
    meter.value = percentage;
    meter.setAttribute('aria-label', label);
  }
  if (percent) {
    percent.textContent = `${percentage}%`;
  }
}
