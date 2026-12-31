/** Native dbt commands change the plan request. Starting it stays in the workbench header. */
import { DbtFileOperationSchema } from '@dvt/contracts';

import type { CanvasViewCopy } from './canvasCopy.types';
import type { DbtCommandBarModel } from './useDbtFileCommand';

const control =
  'h-7 min-w-0 truncate rounded border border-(--border-default) bg-(--surface-panel) px-2 text-xs';

export function DbtFileCommandBar({
  bar,
  copy,
}: Readonly<{
  bar: DbtCommandBarModel & { readonly blockedReason?: string | undefined };
  copy: CanvasViewCopy;
}>): JSX.Element {
  const { mode, targets, resourceId } = bar;
  return (
    <div
      data-slot="dbt-file-commands"
      className="flex items-center gap-2 border-b border-(--border-default) bg-(--surface-panel) px-3 py-1 text-xs"
    >
      <label className="flex min-w-0 items-center gap-2 font-medium">
        dbt
        <select
          aria-label={copy.dbtCommand}
          data-slot="dbt-file-command"
          className={control}
          value={mode}
          onChange={(event) => bar.changeMode(event.currentTarget.value)}
        >
          <option value="workspace">{copy.dbtGraphSelection}</option>
          {DbtFileOperationSchema.shape.command.options.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
      </label>
      {mode !== 'workspace' && (
        <select
          aria-label={copy.dbtResource}
          data-slot="dbt-file-target"
          className={control + ' max-w-[50%] font-mono'}
          disabled={!targets.length}
          value={resourceId}
          onChange={(event) => bar.chooseResource(event.currentTarget.value)}
        >
          <option value="">{targets.length ? copy.dbtChooseResource : copy.dbtNoTarget}</option>
          {targets.map((id) => (
            <option key={id} value={id}>
              {id}
            </option>
          ))}
        </select>
      )}
      {bar.blockedReason && (
        <span role="status" className="min-w-0 flex-1 text-(--text-muted) [overflow-wrap:anywhere]">
          {bar.blockedReason}
        </span>
      )}
      {mode === 'source freshness' && !targets.length && (
        <span role="status" className="text-(--text-muted)">
          {copy.dbtNeedsFreshness}
        </span>
      )}
    </div>
  );
}
