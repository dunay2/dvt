/** Review saved previews or explicitly measure the two admitted variants. */
import {
  TRANSFORM_DATA_SAMPLE_MAX_LIMIT,
  TRANSFORM_DATA_SAMPLE_DEFAULT_LIMIT,
} from '@dvt/contracts';
import { Timer } from 'lucide-react';
import { useState } from 'react';
import { inspectorPropertyClasses } from '../../../components/inspector/inspectorVisualTokens';
import { Button } from '../../../components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
  DialogHeader,
} from '../../../components/ui/dialog';
import { Input } from '../../../components/ui/input';
import { experimentCopy, type ExperimentCopy } from './canvasExperimentCopy';
import type { ExperimentActions } from './bindExperiments';
import {
  useCanvasExperiment,
  measurementParameters,
  type ExperimentController,
} from './useCanvasExperiment';
import { ExperimentReport } from './ExperimentReport';

type Props = Readonly<{ actions: ExperimentActions; language: string }>;
type Controls = Readonly<{ model: ExperimentController; copy: ExperimentCopy }>;

export function CanvasPostgresExperiment({ actions, language }: Props): JSX.Element {
  const model = useCanvasExperiment(actions);
  const copy = experimentCopy(language);
  return (
    <Dialog open={!!model.current} onOpenChange={model.onOpenChange}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className={inspectorPropertyClasses.records.trigger}
          data-slot="canvas-experiment-open"
        >
          <Timer aria-hidden="true" className="size-3.5" />
          {copy.open}
        </Button>
      </DialogTrigger>
      <DialogContent
        data-slot="canvas-experiment-dialog"
        closeLabel={copy.close}
        className="max-h-[90dvh] grid-cols-[minmax(0,1fr)] overflow-auto border-(--border-subtle) bg-(--surface-panel) text-xs text-(--text-default) sm:max-w-[min(56rem,94vw)]"
      >
        <DialogHeader className="pr-6">
          <DialogTitle>{copy.title}</DialogTitle>
          <DialogDescription className="text-xs leading-5 text-(--text-muted)">
            {copy.disclosure}
          </DialogDescription>
        </DialogHeader>
        <MeasurementControls copy={copy} model={model} />
        <Reading copy={copy} model={model} language={language} />
      </DialogContent>
    </Dialog>
  );
}

function MeasurementControls({ model, copy }: Controls): JSX.Element {
  const [limit, setLimit] = useState(String(TRANSFORM_DATA_SAMPLE_DEFAULT_LIMIT));
  const [volume, setVolume] = useState('');
  const values = measurementParameters(limit, volume);
  const disabled = !!model.current?.pending;
  return (
    <div className="flex flex-wrap items-end gap-3 border-y border-(--border-subtle) py-3">
      <label className="grid gap-1">
        {copy.limit} · 1–{TRANSFORM_DATA_SAMPLE_MAX_LIMIT}
        <Input
          className="h-8 w-full"
          type="number"
          min={1}
          max={TRANSFORM_DATA_SAMPLE_MAX_LIMIT}
          disabled={disabled}
          data-slot="canvas-experiment-limit"
          value={limit}
          onChange={(event) => setLimit(event.currentTarget.value)}
        />
      </label>
      <label className="grid gap-1">
        {copy.volume}
        <Input
          className="h-8 w-full"
          type="number"
          min={1}
          disabled={disabled}
          placeholder={copy.optional}
          data-slot="canvas-experiment-volume"
          value={volume}
          onChange={(event) => setVolume(event.currentTarget.value)}
        />
      </label>
      <Button
        size="sm"
        type="button"
        onClick={() => values && model.execute(values)}
        disabled={!model.current?.history || !values}
        data-slot="canvas-experiment-execute"
      >
        {copy.execute}
      </Button>
      <Button
        size="sm"
        type="button"
        variant="outline"
        disabled={disabled}
        onClick={model.refresh}
        data-slot="canvas-experiment-refresh"
      >
        {copy.refresh}
      </Button>
    </div>
  );
}

function Reading({
  model,
  copy,
  language,
}: Controls & Readonly<{ language: string }>): JSX.Element | null {
  const { current, selected } = model;
  if (!current) return null;
  if (current.pending) return <p role="status">{copy[current.pending]}</p>;
  if (current.failure)
    return (
      <div role="alert" className="flex flex-wrap items-center gap-3">
        {copy.errors[current.failure]}
        {current.intent && current.failure === 'unavailable' && (
          <Button
            variant="outline"
            size="sm"
            type="button"
            onClick={model.retry}
            data-slot="canvas-experiment-retry"
          >
            {copy.retry}
          </Button>
        )}
      </div>
    );
  if (!selected || !current.history) return <p className="text-(--text-muted)">{copy.empty}</p>;
  return (
    <>
      <label className="flex flex-wrap items-center gap-2 font-medium">
        {copy.history}
        <select
          className="rounded border border-(--border-subtle) bg-(--surface-panel) px-2 py-1 tabular-nums"
          data-slot="canvas-experiment-history"
          value={selected.request.requestId}
          onChange={(event) => model.select(event.currentTarget.value)}
        >
          {current.history.experiments.map((item) => (
            <option value={item.request.requestId} key={item.request.requestId}>
              {new Date(item.startedAt).toLocaleString(language)} · {copy.status[item.status]} ·{' '}
              {item.request.requestId.slice(0, 8)}
            </option>
          ))}
        </select>
      </label>
      <ExperimentReport
        key={selected.request.requestId}
        receipt={selected}
        history={current.history}
        copy={copy}
        language={language}
      />
    </>
  );
}
