/** Choose a protected Canvas output and inspect its scope without submitting a plan. */
import { useCallback, useId, useMemo, useState, type ReactNode } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ListTree,
  Workflow,
  TriangleAlert,
} from 'lucide-react';
import { CanvasOutputPicker } from './CanvasOutputPicker';
import { ReviewedRequirements } from './CanvasFlowRequirements';
import { CanvasNodeHeaderAction } from '../../components/canvas/CanvasNodeMenuTrigger';
import { canvasNodeEmbeddedControlProps } from '../../components/canvas/canvasNodeInteractionBoundary';
import { Button } from '../../components/ui/button';
import { useCanvasInteractionStore } from '../../stores/canvasInteractionStore';
import type { CanvasViewCopy } from './canvasCopy.types';
import type {
  CanvasPreviewOutputCandidate,
  PlanRunReadinessReadModel,
} from './canvasPlanReadiness';
import { describePlanScope } from './canvasReadinessPresentation';
import styles from './CanvasViewportSurfaceView.module.css';

type Props = Readonly<{
  children: ReactNode;
  cardControl: ReactNode;
  readiness?: PlanRunReadinessReadModel;
  canSelect: boolean;
  onFocusOutput?: (id: string) => void;
  copy: CanvasViewCopy;
}>;
type Review = NonNullable<PlanRunReadinessReadModel['outputReview']>;
type Choice = Readonly<{
  outputs: readonly CanvasPreviewOutputCandidate[];
  selected?: Review['selected'];
  maxParallel: number;
  choose: (ids: string[], maxParallel?: number) => void;
  copy: CanvasViewCopy;
}>;

function useCardAction({ outputs, selected, choose, copy }: Choice) {
  const names = useMemo(() => new Map(outputs.map(({ id, name }) => [id, name])), [outputs]);
  return useCallback(
    (id: string, className: string) => {
      const name = names.get(id);
      if (name == null) return null;
      const label = copy.previewReviewPlan + ' · ' + name;
      return (
        <button
          {...canvasNodeEmbeddedControlProps}
          type="button"
          className={className}
          data-slot="canvas-output-plan"
          aria-label={label}
          title={label}
          aria-pressed={selected?.some((item) => item.id === id) ?? false}
          onClick={(event) => {
            event.stopPropagation();
            choose([id]);
          }}
          onDoubleClick={(event) => event.stopPropagation()}
        >
          <ListTree size={16} aria-hidden="true" />
        </button>
      );
    },
    [names, selected, choose, copy.previewReviewPlan]
  );
}

function OutputSelector({ outputs, selected, maxParallel, choose, copy }: Choice) {
  if (outputs.length === 1) {
    const only = outputs[0]!;
    if (selected)
      return (
        <strong className={styles.outputName} title={only.name}>
          {only.name}
        </strong>
      );
    return (
      <Button variant="outline" size="sm" onClick={() => choose([only.id])}>
        <span className={styles.outputName} title={only.name}>
          {copy.previewReviewPlan} · {only.name}
        </span>
      </Button>
    );
  }
  return (
    <CanvasOutputPicker
      outputs={outputs}
      selected={selected}
      maxParallel={maxParallel}
      choose={choose}
      copy={copy}
    />
  );
}

function PlanDetails({
  choose,
  review,
  copy,
  summary,
  id,
}: Readonly<{
  choose: Choice['choose'];
  review: Review;
  copy: CanvasViewCopy;
  summary: string;
  id: string;
}>) {
  const { selected } = review;
  const { inputs, targets, sourceLabel } = describePlanScope(review, copy);
  return (
    <section
      id={id}
      className={styles.planDetails}
      aria-label={copy.previewReviewPlan}
      data-slot="canvas-plan-scope"
    >
      <dl>
        <div>
          <dt>{sourceLabel}</dt>
          <dd>{inputs}</dd>
        </div>
        <div>
          <dt>{copy.previewReviewModel}</dt>
          <dd>{selected.map((item) => item.model).join(', ')}</dd>
        </div>
        <div>
          <dt>{copy.planPreviewTargetLabel}</dt>
          <dd>{targets}</dd>
        </div>
        {selected.length > 1 && (
          <div>
            <dt>{copy.previewPublicationLimit}</dt>
            <dd>{review.maxParallel === 1 ? copy.previewOneAtATime : review.maxParallel}</dd>
          </div>
        )}
      </dl>
      <ReviewedRequirements review={review} choose={choose} />
      <p role="status">{summary}</p>
    </section>
  );
}

function PlanToggle({
  review,
  open,
  copy,
  id,
  toggle,
}: Readonly<{
  review: Review;
  open: boolean;
  copy: CanvasViewCopy;
  id: string;
  toggle: () => void;
}>) {
  const Chevron = open ? ChevronDown : ChevronUp;
  return (
    <>
      <span className={styles.planState}>
        {review.confirmed ? (
          <>
            <CheckCircle2 size={14} aria-hidden="true" />
            {copy.previewReviewConfirmed} · {copy.planPreviewStepsLabel}{' '}
            {review.confirmed.stepCount}
          </>
        ) : (
          copy.previewScopeTitle
        )}
      </span>
      <Button
        size="sm"
        variant="ghost"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={toggle}
      >
        {open ? copy.previewHidePlan : copy.previewReviewPlan}{' '}
        <Chevron aria-hidden="true" size={14} />
      </Button>
    </>
  );
}

const noOutputs: readonly CanvasPreviewOutputCandidate[] = [];

function outputChoices(
  readiness: Props['readiness'],
  canSelect: boolean,
  copy: CanvasViewCopy,
  choose: Choice['choose']
) {
  const review = readiness?.outputReview;
  const outputs = review?.outputs ?? readiness?.diagnostic?.outputCandidates;
  const choice = {
    outputs: canSelect && outputs ? outputs : noOutputs,
    selected: review?.selected,
    maxParallel: review?.maxParallel ?? 1,
    choose,
    copy,
  };
  return { choice, review, visible: outputs != null };
}

function PlanBar({
  cardControl,
  visible,
  choice,
  review,
  summary,
  open,
  toggle,
}: Readonly<{
  cardControl: ReactNode;
  visible: boolean;
  choice: Choice;
  review?: Review;
  summary: string;
  open: boolean;
  toggle: () => void;
}>) {
  const id = useId();
  const { copy, outputs } = choice;
  return (
    <div className={styles.previewChoices} data-slot="flow-bar">
      {visible && review && open && (
        <PlanDetails choose={choice.choose} id={id} review={review} copy={copy} summary={summary} />
      )}
      <div className={styles.flowRow}>
        <strong className={styles.flowTitle}>
          <Workflow size={15} aria-hidden="true" />
          {copy.canvasContextMenuCanvasGroupLabel}
        </strong>
        {cardControl}
        {visible && (
          <aside
            className={styles.outputRow}
            data-slot="canvas-preview-output-choices"
            tabIndex={outputs.length === 0 ? -1 : undefined}
          >
            {outputs.length > 0 ? (
              <>
                <span className={styles.outputLabel}>{copy.previewOutputLabel}</span>
                <OutputSelector {...choice} />
                {review && (
                  <PlanToggle id={id} review={review} open={open} copy={copy} toggle={toggle} />
                )}
              </>
            ) : (
              <>
                <TriangleAlert size={14} aria-hidden="true" />
                {summary}
              </>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}

export function CanvasPreviewOutputChoices({
  children,
  cardControl,
  readiness,
  canSelect,
  onFocusOutput,
  copy,
}: Props) {
  const [open, setOpen] = useState(false);
  const select = useCanvasInteractionStore((state) => state.setSelectedNodes);
  const choose = useCallback(
    (outputs: string[], maxParallel?: number) => {
      select(outputs, maxParallel);
      setOpen(true);
    },
    [select]
  );
  const { choice, review, visible } = outputChoices(readiness, canSelect, copy, choose);
  const action = useCardAction(choice);
  const locate = (ids: string[], maxParallel?: number) => {
    choose(ids, maxParallel);
    if (ids.length === 1) onFocusOutput?.(ids[0]!);
  };
  return (
    <>
      <CanvasNodeHeaderAction.Provider value={action}>{children}</CanvasNodeHeaderAction.Provider>
      <PlanBar
        cardControl={cardControl}
        visible={visible}
        choice={{ ...choice, choose: locate }}
        review={review}
        summary={readiness?.summary ?? ''}
        open={open}
        toggle={() => setOpen((current) => !current)}
      />
    </>
  );
}
