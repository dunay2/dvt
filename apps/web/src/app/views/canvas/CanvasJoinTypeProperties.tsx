/** JOIN type presentation uses output-impact facts, never speculative command execution. */
import type { SubstraitDocument } from '@dvt/substrait-analysis';
import type { DvtSubstraitJoinType } from '@dvt/postgres-projection';
import type { SelectedJoin } from './canvasSelectedJoin';
import type { CanvasRelationalTreeWorkbenchCopy } from './canvasRelationalTreeWorkbench.types';
import { useCanvasJoinTypeControl } from './useCanvasJoinTypeControl';

export function CanvasJoinTypeProperties({
  selected,
  copy,
  onChange,
  disabled = false,
}: Readonly<{
  selected: SelectedJoin;
  copy: CanvasRelationalTreeWorkbenchCopy;
  onChange: (document: SubstraitDocument) => void;
  disabled?: boolean;
}>) {
  const command = useCanvasJoinTypeControl(selected, copy, onChange);
  const { choices } = command;
  if (choices.length === 0) return null;
  return (
    <div className="mb-3 space-y-2 border-b border-(--border-subtle) pb-2">
      <label className="block space-y-1 text-[11px] text-(--text-muted)">
        <span>{copy.inspectorDvtSubstraitJoinTypeLabel}</span>
        <select
          data-slot="canvas-relational-tree-join-type"
          value={selected.type}
          disabled={disabled || command.state === 'busy'}
          className="h-8 w-full rounded border border-(--border-subtle) bg-(--surface-subtle) px-2 text-xs font-medium text-(--primary)"
          onChange={(event) => {
            const joinType = Number(event.currentTarget.value) as DvtSubstraitJoinType;
            void command.select(joinType);
          }}
        >
          {choices.map((choice) => (
            <option
              key={choice.type}
              value={choice.type}
              disabled={choice.disabled}
              className="bg-(--surface-subtle) text-(--text-default)"
            >
              {choice.label}
            </option>
          ))}
        </select>
      </label>
      {command.state === 'error' ? (
        <p role="alert">{copy.inspectorDvtRelationalUnavailable}</p>
      ) : null}
    </div>
  );
}
