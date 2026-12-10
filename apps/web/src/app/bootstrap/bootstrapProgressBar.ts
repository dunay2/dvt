/** Owned concern: update the pre-React startup progress meter from a bootstrap snapshot. */
import { BOOTSTRAP_DOM } from './appBootstrapDomContract';

export type BootstrapProgressSnapshot = {
  percentage: number;
  label: string;
};

export function renderBootstrapProgress(snapshot: BootstrapProgressSnapshot): void {
  const root = document.getElementById(BOOTSTRAP_DOM.progressId);
  const meter = root?.querySelector('progress');
  const percent = root?.querySelector(BOOTSTRAP_DOM.progressPercentSelector);
  if (meter) {
    meter.value = snapshot.percentage;
    meter.setAttribute('aria-label', snapshot.label);
  }
  if (percent) {
    percent.textContent = `${snapshot.percentage}%`;
  }
}
