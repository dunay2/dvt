/** Owned concern: expose operational views and their current diagnostic count on the shell rail. */
import { CircleAlert, List } from 'lucide-react';
import styles from './ShellOperationalRail.module.css';
import type { ShellTopBarCopy } from './copy';
import { useOperationalDrawerContributionStore } from './operationalDrawerContributionStore';
import type { ShellOperationalView } from './types';

export function ShellOperationalRail({
  onCanvasRoute,
  operationalView,
  onOperationalViewChange,
  copy,
}: Readonly<{
  onCanvasRoute: boolean;
  operationalView: ShellOperationalView | null;
  onOperationalViewChange: (view: ShellOperationalView | null) => void;
  copy: ShellTopBarCopy;
}>): JSX.Element {
  const problemCount = useOperationalDrawerContributionStore((state) =>
    onCanvasRoute ? (state.contribution?.problems.items.length ?? null) : null
  );
  return (
    <div data-slot="shell-operational-bar" className={styles.bar}>
      {(
        [
          ['log', copy.operationalDrawerLog, List, null],
          ['problems', copy.operationalDrawerProblems, CircleAlert, problemCount],
        ] as const
      ).map(([id, label, Icon, count]) => {
        const hasCount = count != null && count > 0;
        const active = operationalView === id;
        const accessibleLabel = hasCount ? `${label} (${count})` : label;
        return (
          <button
            key={id}
            id={`shell-operational-${id}`}
            type="button"
            className={styles.action}
            aria-label={accessibleLabel}
            aria-pressed={active}
            aria-controls={active ? 'shell-operational-workspace' : undefined}
            data-active={active}
            onClick={() => onOperationalViewChange(active ? null : id)}
          >
            <Icon aria-hidden="true" size={15} />
            {label}
            {hasCount ? (
              <span aria-hidden="true" className={styles.count}>
                {count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
