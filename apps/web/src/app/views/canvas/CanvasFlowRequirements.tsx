/** Present publication controls on the confirmed Flow and the reviewed execution. */
import { useState } from 'react';
import { DVT_POSTGRES_MAX_PUBLICATIONS, effectivePublicationRequirements } from '@dvt/contracts';
import { Button } from '../../components/ui/button';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import type { CanvasOutputReview } from './canvasDvtPreviewProjection';
import type { CanvasShellProps } from './canvasShell.types';
import type { CanvasNodeWorkbenchContribution } from './canvasNodeWorkbenchContribution';
import {
  assignStage,
  requirementConflict,
  stageConflict,
  type FlowStages,
  type StageChange,
  type FlowOutput,
  type FlowRequirements,
  type RequirementChange,
} from './canvasRequirementPolicy';

const labels = {
  es: {
    title: 'Requiere que termine bien',
    stage: 'Etapa de publicación',
    free: 'Sin etapa',
    order: 'Cada etapa espera a las anteriores.',
    cycle: 'Esta publicación depende del resultado actual. Se formaría un ciclo.',
    limit: 'El plan admite hasta tres publicaciones.',
    failed: 'No se guardó el cambio. Revisa la versión del Flow.',
    add: (name: string) => 'Añadir ' + name + ' a la ejecución',
  },
  en: {
    title: 'Requires successful completion',
    stage: 'Publication stage',
    free: 'No stage',
    order: 'Each stage waits for all earlier stages.',
    cycle: 'This publication depends on the current result. Adding it would create a cycle.',
    limit: 'The plan allows up to three publications.',
    failed: 'The change was not saved. Check the Flow revision.',
    add: (name: string) => 'Add ' + name + ' to the run',
  },
};

type Editor = Readonly<{
  publicationId: string;
  outputs: readonly FlowOutput[];
  rules: FlowRequirements;
  stages?: FlowStages;
  save?: (change: RequirementChange | StageChange) => Promise<string | null>;
}>;

function useRequirementSave({ save }: Editor) {
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const submit = async (change: RequirementChange | StageChange): Promise<void> => {
    if (!save || pending) return;
    setPending(true);
    setFailed(false);
    try {
      const result = await save(change);
      setFailed(result === null);
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  };
  return { pending, failed, submit };
}

function alternatives(outputs: readonly FlowOutput[], publicationId: string) {
  const connection = outputs.find((output) => output.id === publicationId)?.publication
    ?.connectionId;
  return outputs.filter(
    (item) => item.id !== publicationId && item.publication?.connectionId === connection
  );
}

function StageSelector({
  editor,
  submit,
  copy,
}: Readonly<{
  editor: Editor;
  submit: (change: StageChange) => Promise<void>;
  copy: (typeof labels)['es'];
}>) {
  const { publicationId, stages, outputs, rules } = editor;
  const current = (stages?.findIndex((group) => group.includes(publicationId)) ?? -1) + 1;
  const count = Math.min(DVT_POSTGRES_MAX_PUBLICATIONS, (stages?.length ?? 0) + 1);
  const change = (stage: number): StageChange => ({ kind: 'stage', stage, publicationId });
  return (
    <label className="block">
      {copy.stage}
      <select
        className="ml-2 rounded border bg-(--surface-panel) px-1"
        value={current}
        onChange={(event) => void submit(change(Number(event.currentTarget.value)))}
      >
        <option value="0">{copy.free}</option>
        {Array.from({ length: count }, (_, index) => {
          const stage = index + 1;
          const publicationStages = assignStage(stages, change(stage));
          const conflict = stageConflict(
            { publicationRequirements: rules, publicationStages },
            outputs
          );
          return (
            <option key={stage} value={stage} disabled={!!conflict}>
              {stage} {conflict && copy[conflict]}
            </option>
          );
        })}
      </select>
      <small className="block">{copy.order}</small>
    </label>
  );
}

export function RequirementEditor(props: Editor) {
  const { publicationId, outputs, rules, save } = props;
  const effective = effectivePublicationRequirements({
    publicationRequirements: rules,
    publicationStages: props.stages,
  });
  const copy = labels[useApplicationLanguageStore((s) => s.language)];
  const { pending, failed, submit } = useRequirementSave(props);
  const candidates = alternatives(outputs, publicationId);
  const required = rules?.find((rule) => rule.publicationId === publicationId)?.requires ?? [];
  return (
    <fieldset className="space-y-1 text-xs" disabled={!save || pending} aria-busy={pending}>
      <legend className="font-medium">{copy.title}</legend>
      {candidates.map(({ id, name }) => {
        const checked = required.includes(id);
        const conflict = checked
          ? undefined
          : requirementConflict(effective, outputs, publicationId, id);
        return (
          <label key={id} className="flex items-start gap-2">
            <input
              type="checkbox"
              checked={checked}
              disabled={!!conflict}
              onChange={(event) =>
                void submit({
                  kind: 'requirement',
                  publicationId,
                  predecessorId: id,
                  required: event.currentTarget.checked,
                })
              }
            />
            <span className="break-all">
              {name}
              {conflict && <small className="block">{copy[conflict]}</small>}
            </span>
          </label>
        );
      })}
      <StageSelector editor={props} submit={submit} copy={copy} />
      {failed && <p role="alert">{copy.failed}</p>}
    </fieldset>
  );
}

export function requirementContribution(
  panels: Pick<CanvasShellProps['panels'], 'activeCanvas' | 'inspectorNode'> & {
    canEditNode: boolean;
  },
  readiness: CanvasShellProps['chromeState']['planRunReadiness'] | undefined,
  command: CanvasShellProps['canvasCommands']['flowRevision'],
  revision: string | undefined
): CanvasNodeWorkbenchContribution[] {
  const { activeCanvas, inspectorNode, canEditNode } = panels;
  const outputs = readiness?.outputReview?.outputs ?? readiness?.diagnostic?.outputCandidates;
  if (!activeCanvas || !inspectorNode || !outputs) return [];
  const current = outputs.find(
    (item) => item.id === inspectorNode.id || item.publication?.modelId === inspectorNode.id
  );
  if (!current?.publication) return [];
  const candidates = alternatives(outputs, current.id);
  if (!candidates.length) return [];
  const save =
    canEditNode && revision && command
      ? (change: RequirementChange | StageChange) =>
          command({ ...change, flowId: activeCanvas.id, revision })
      : undefined;
  return [
    {
      id: 'flow-requirements',
      nodeId: inspectorNode.id,
      sectionId: 'general',
      placement: 'before-body',
      content: (
        <RequirementEditor
          key={JSON.stringify([activeCanvas.id, revision, current.id])}
          publicationId={current.id}
          rules={activeCanvas.publicationRequirements}
          stages={activeCanvas.publicationStages}
          outputs={outputs}
          save={save}
        />
      ),
    },
  ];
}

export function ReviewedRequirements({
  review,
  choose,
}: Readonly<{
  review: CanvasOutputReview;
  choose: (ids: string[], maxParallel: number) => void;
}>) {
  const copy = labels[useApplicationLanguageStore((s) => s.language)];
  if (!review.requirements?.length && !review.missing?.length) return null;
  const names = new Map(review.outputs.map(({ id, name }) => [id, name]));
  const name = (id: string) => names.get(id) ?? id;
  const missing = review.missing ?? [];
  const ids = [...review.selected.map((output) => output.id), ...missing];
  const canAdd =
    ids.length <= DVT_POSTGRES_MAX_PUBLICATIONS && missing.every((id) => names.has(id));
  return (
    <>
      {review.requirements?.map((rule) => (
        <p key={rule.publicationId}>
          {name(rule.publicationId)} · {copy.title} {rule.requires.map(name).join(', ')}
        </p>
      ))}
      {missing.length > 0 && canAdd && (
        <Button size="sm" type="button" onClick={() => choose(ids, review.maxParallel)}>
          {copy.add(missing.map(name).join(', '))}
        </Button>
      )}
    </>
  );
}
