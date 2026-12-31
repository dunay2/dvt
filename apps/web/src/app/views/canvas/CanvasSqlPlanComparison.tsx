/** Display authorized PostgreSQL estimates and their exact saved context. */
import type { CanvasPostgresPlanEvidence } from '@dvt/contracts';
import { GitCompareArrows, RefreshCw } from 'lucide-react';
import { inspectorPropertyClasses } from '../../components/inspector/inspectorVisualTokens';
import { Button } from '../../components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '../../components/ui/dialog';
import type { CanvasViewCopy } from './canvasCopy.types';
import type { CanvasPlanActions } from './canvasDvtSubstraitOutputProjection';
import { postgresInspectionVersion } from './postgresInspectionVersion';
import { useCanvasPlanHistory } from './useCanvasPlanHistory';

type Labels = Readonly<{ copy: CanvasViewCopy; language: string }>;
type Props = Labels & Readonly<{ plans: CanvasPlanActions; paired: boolean }>;
type History = ReturnType<typeof useCanvasPlanHistory>;

export function CanvasSqlPlanComparison({ plans, paired, copy, language }: Props): JSX.Element {
  const history = useCanvasPlanHistory(plans);
  const title = paired ? copy.inspectorPlanCompare : copy.inspectorPlanSingle;
  return (
    <Dialog open={history.open} onOpenChange={history.onOpenChange}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className={inspectorPropertyClasses.records.trigger}
          data-slot="canvas-sql-compare"
        >
          <GitCompareArrows aria-hidden="true" className="size-3.5" />
          {title}
        </Button>
      </DialogTrigger>
      <DialogContent
        data-slot="canvas-sql-plans"
        closeLabel={copy.nodeWorkbenchCloseLabel}
        className="h-[min(36rem,90dvh)] grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)] gap-3 overflow-hidden border-(--border-subtle) bg-(--surface-panel) p-4 text-xs text-(--text-default) sm:max-w-[min(56rem,94vw)]"
      >
        <DialogHeader className="pr-6">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className="text-xs leading-5 text-(--text-muted)">
            {copy.inspectorPlanNotice}
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 space-y-3 overflow-y-auto [scrollbar-gutter:stable]">
          <HistoryToolbar history={history} copy={copy} language={language} />
          {history.pending && <p role="status">{copy.inspectorPlanLoading}</p>}
          {history.failed && <p role="alert">{copy.inspectorPlanUnavailable}</p>}
          {history.selected && (
            <Estimate receipt={history.selected} copy={copy} language={language} />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function HistoryToolbar({ history, copy, language }: Labels & Readonly<{ history: History }>) {
  const { selected, failed } = history;
  if (!selected && !failed) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      {selected && (
        <label className="flex min-w-0 flex-wrap items-center gap-2">
          <span>{copy.inspectorPlanHistory}</span>
          <select
            className="min-w-0 max-w-full rounded border border-(--border-subtle) bg-(--surface-panel) px-2 py-1 tabular-nums"
            data-slot="canvas-plan-history"
            value={selected.requestId}
            disabled={history.pending}
            onChange={(event) => history.select(event.currentTarget.value)}
          >
            {history.rows.map((row, index) => (
              <option key={row.requestId} value={row.requestId}>
                {new Date(row.observation.observedAt).toLocaleString(language)} ·{' '}
                {history.rows.length - index}
              </option>
            ))}
          </select>
        </label>
      )}
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={history.pending}
        onClick={failed ? history.retry : history.refresh}
        data-slot={failed ? 'canvas-plan-retry' : 'canvas-plan-refresh'}
      >
        <RefreshCw aria-hidden="true" className="size-3.5" />
        {failed ? copy.inspectorPlanRetry : copy.inspectorPlanRefresh}
      </Button>
    </div>
  );
}

function Estimate({
  receipt,
  copy,
  language,
}: Labels & Readonly<{ receipt: CanvasPostgresPlanEvidence }>) {
  const { observation, connectionRef, scope, subject } = receipt;
  const number = new Intl.NumberFormat(language, { maximumFractionDigits: 2 });
  const version = postgresInspectionVersion(observation.serverVersion);
  return (
    <>
      <div className={observation.readable ? 'grid gap-4 sm:grid-cols-2' : 'grid gap-4'}>
        <PlanTable
          plan={observation.original}
          label={copy.inspectorSqlOriginalLabel}
          copy={copy}
          number={number}
        />
        {observation.readable && (
          <PlanTable
            plan={observation.readable}
            label={copy.inspectorSqlReadableLabel}
            copy={copy}
            number={number}
          />
        )}
      </div>
      <details className="break-words border-t border-(--border-subtle) pt-2 text-(--text-muted)">
        <summary className="cursor-pointer">{copy.inspectorPlanObserved}</summary>
        <p className="my-1">
          PostgreSQL {version} · {scope.environmentId} · {connectionRef.connectionId}
        </p>
        <p>
          {copy.inspectorPlanRevision} <code>{subject.draftRevision}</code>
        </p>
        <time dateTime={observation.observedAt}>
          {new Date(observation.observedAt).toLocaleString(language)}
        </time>
        <p className="mt-1 font-mono">
          seq_page_cost {number.format(observation.settings.seqPageCost)} · random_page_cost{' '}
          {number.format(observation.settings.randomPageCost)}
        </p>
      </details>
    </>
  );
}

function PlanTable({
  plan,
  label,
  copy,
  number,
}: Readonly<{
  plan: CanvasPostgresPlanEvidence['observation']['original'];
  label: string;
  copy: CanvasViewCopy;
  number: Intl.NumberFormat;
}>) {
  return (
    <section className="min-w-0 overflow-x-auto">
      <table className="w-full text-right tabular-nums">
        <caption className="mb-2 text-left font-semibold">{label}</caption>
        <thead className="text-(--text-muted)">
          <tr>
            <th scope="col" className="text-left font-normal">
              {copy.inspectorPlanOperator}
            </th>
            <th scope="col" className="px-2 font-normal">
              {copy.inspectorPlanRows}
            </th>
            <th scope="col" className="font-normal">
              {copy.inspectorPlanCost}
            </th>
          </tr>
        </thead>
        <tbody>
          {plan.operators.map((op, index) => (
            <tr key={index} className="border-t border-(--border-subtle) first:font-semibold">
              <th scope="row" className="py-1.5 text-left font-[inherit] whitespace-nowrap">
                <span aria-hidden="true" className="whitespace-pre text-(--text-muted)">
                  {op.depth ? '  '.repeat(op.depth - 1) + '└ ' : ''}
                </span>
                {op.kind} {op.source && <span className="text-(--text-muted)">{op.source}</span>}
              </th>
              <td className="px-2">{number.format(op.estimatedRows)}</td>
              <td>{number.format(op.totalCost)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
