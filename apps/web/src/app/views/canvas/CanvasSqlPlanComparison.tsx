/** Display estimates only while the user is inspecting this exact SQL pair. */
import type { PostgresPlanComparison } from '@dvt/contracts';
import { GitCompareArrows } from 'lucide-react';
import { useState } from 'react';
import { inspectorPropertyClasses } from '../../components/inspector/inspectorVisualTokens';
import { Button } from '../../components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '../../components/ui/popover';
import type { CanvasViewCopy } from './canvasCopy.types';

export type CompareSqlPlans = () => Promise<PostgresPlanComparison>;
type Props = Readonly<{ compare: CompareSqlPlans; copy: CanvasViewCopy; language: string }>;
type Inspection = Readonly<{ compare: CompareSqlPlans; result?: PostgresPlanComparison | null }>;

function useInspection(compare: CompareSqlPlans) {
  const [inspection, setInspection] = useState<Inspection>();
  function onOpenChange(open: boolean) {
    if (!open) {
      setInspection(undefined);
      return;
    }
    const pending = { compare };
    setInspection(pending);
    const complete = (result: PostgresPlanComparison | null) =>
      setInspection((current) => (current === pending ? { compare, result } : current));
    void compare().then(complete, () => complete(null));
  }
  return { onOpenChange, open: inspection?.compare === compare, result: inspection?.result };
}

export function CanvasSqlPlanComparison({ compare, copy, language }: Props): JSX.Element {
  const { open, onOpenChange, result } = useInspection(compare);
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className={inspectorPropertyClasses.records.trigger}
          data-slot="canvas-sql-compare"
        >
          <GitCompareArrows aria-hidden="true" className="size-3.5" />
          {copy.inspectorPlanCompare}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        data-slot="canvas-sql-plans"
        aria-label={copy.inspectorPlanCompare}
        align="end"
        collisionPadding={12}
        className="w-[min(42rem,calc(100vw-2rem))] max-h-[min(75vh,var(--radix-popover-content-available-height))] space-y-3 overflow-auto border-(--border-subtle) bg-(--surface-panel) text-xs text-(--text-default)"
      >
        {result === undefined && <p role="status">{copy.inspectorPlanLoading}</p>}
        {result === null && <p role="alert">{copy.inspectorPlanUnavailable}</p>}
        {result && <PlanPair pair={result} copy={copy} language={language} />}
      </PopoverContent>
    </Popover>
  );
}

function PlanPair({
  pair,
  copy,
  language,
}: Readonly<{ pair: PostgresPlanComparison; copy: CanvasViewCopy; language: string }>) {
  const number = new Intl.NumberFormat(language, { maximumFractionDigits: 2 });
  const version = Number(pair.serverVersion);
  return (
    <>
      <p className="leading-5 text-(--text-muted)">{copy.inspectorPlanNotice}</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <PlanTable
          plan={pair.original}
          label={copy.inspectorSqlOriginalLabel}
          copy={copy}
          number={number}
        />
        <PlanTable
          plan={pair.readable}
          label={copy.inspectorSqlReadableLabel}
          copy={copy}
          number={number}
        />
      </div>
      <details className="break-words border-t border-(--border-subtle) pt-2 text-(--text-muted)">
        <summary className="cursor-pointer">{copy.inspectorPlanObserved}</summary>
        <p className="my-1">
          PostgreSQL {Math.floor(version / 10000)}.{version % 10000} · {pair.scope.environmentId} ·{' '}
          {pair.connectionRef.connectionId}
        </p>
        <time dateTime={pair.observedAt}>{new Date(pair.observedAt).toLocaleString(language)}</time>
        <p className="mt-1 font-mono">
          seq_page_cost {number.format(pair.settings.seqPageCost)} · random_page_cost{' '}
          {number.format(pair.settings.randomPageCost)}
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
  plan: PostgresPlanComparison['original'];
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
                {op.kind}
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
