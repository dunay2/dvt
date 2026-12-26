/** Stage a selection locally. Only an explicit review changes the execution intent. */
import { FlowOutputPickerContext } from './useFlowOutputReview';
import { ChevronDown } from 'lucide-react';
import styles from './CanvasViewportSurfaceView.module.css';
import { useContext, useState } from 'react';
import { DVT_POSTGRES_MAX_PUBLICATIONS } from '@dvt/contracts';
import { Button } from '../../components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '../../components/ui/dialog';
import { outputSelectionHint } from './canvasReadinessPresentation';
import type { CanvasPreviewOutputCandidate } from './canvasPlanReadiness';
import type { CanvasViewCopy } from './canvasCopy.types';

type Props = Readonly<{
  outputs: readonly CanvasPreviewOutputCandidate[];
  selected: readonly string[];
  maxParallel: number;
  apply: (ids: string[], maxParallel: number) => void;
  close: () => void;
  copy: CanvasViewCopy;
}>;

function toggleOutput(ids: readonly string[], id: string): readonly string[] {
  if (ids.includes(id)) return ids.filter((current) => current !== id);
  if (ids.length >= DVT_POSTGRES_MAX_PUBLICATIONS) return ids;
  return [...ids, id];
}

function OutputDialog({ outputs, selected, maxParallel, apply, close, copy }: Props) {
  const [pending, setPending] = useState(selected);
  const [limit, setLimit] = useState(maxParallel);
  const toggle = (id: string) => {
    const next = toggleOutput(pending, id);
    setPending(next);
    if (limit > next.length) setLimit(1);
  };
  const atLimit = pending.length >= DVT_POSTGRES_MAX_PUBLICATIONS;
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent data-slot="flow-output-picker">
        <DialogTitle>{copy.previewChooseOutputAction}</DialogTitle>
        <DialogDescription>{outputSelectionHint(copy)}</DialogDescription>
        <div className="flex max-h-[50dvh] flex-col gap-1 overflow-auto">
          {outputs.map(({ id, name }) => {
            const checked = pending.includes(id);
            return (
              <label
                key={id}
                className="flex min-w-0 items-center gap-2 rounded-sm p-2 hover:bg-(--surface-selected) has-disabled:opacity-60"
              >
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={!checked && atLimit}
                  onChange={() => toggle(id)}
                />
                <span className="break-all">{name}</span>
              </label>
            );
          })}
        </div>
        {pending.length > 1 && (
          <label className="flex items-center justify-between gap-2">
            {copy.previewPublicationLimit}
            <select
              data-slot="flow-publication-limit"
              className="rounded border bg-(--surface-panel) px-2 py-1"
              value={limit}
              onChange={(event) => setLimit(Number(event.currentTarget.value))}
            >
              <option value={1}>{copy.previewOneAtATime}</option>
              {pending.slice(1).map((id, index) => (
                <option key={id} value={index + 2}>
                  {index + 2}
                </option>
              ))}
            </select>
          </label>
        )}
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={close}>
            {copy.inspectorCancelLabel}
          </Button>
          <Button
            type="button"
            disabled={!pending.length}
            onClick={() => apply([...pending], limit)}
          >
            {copy.previewReviewPlan}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function CanvasOutputPicker({
  outputs,
  selected,
  maxParallel,
  choose,
  copy,
}: Readonly<{
  outputs: Props['outputs'];
  selected?: readonly CanvasPreviewOutputCandidate[];
  maxParallel: number;
  choose: Props['apply'];
  copy: CanvasViewCopy;
}>) {
  const [open, setOpen] = useState(false);
  const closeRequest = useContext(FlowOutputPickerContext);
  const close = () => {
    setOpen(false);
    closeRequest?.();
  };
  const ids = selected?.map((item) => item.id) ?? [];
  const label = selected?.map((item) => item.name).join(', ') || copy.previewChooseOutputAction;
  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="outline"
        aria-haspopup="dialog"
        title={label}
        onClick={() => setOpen(true)}
      >
        <span className={styles.outputName}>{label}</span>
        <ChevronDown size={14} aria-hidden="true" />
      </Button>
      {(open || closeRequest !== null) && (
        <OutputDialog
          key={JSON.stringify([outputs, ids, maxParallel])}
          outputs={outputs}
          selected={ids}
          maxParallel={maxParallel}
          close={close}
          apply={(next, limit) => {
            close();
            choose(next, limit);
          }}
          copy={copy}
        />
      )}
    </>
  );
}
